// Only use a fresh browser profile. Never send to existing user subscriptions.
require("dotenv/config");
const { chromium } = require("../../frontend/node_modules/playwright");
const webPush = require("web-push");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
async function main() {
  const origin = new URL(process.env.PUSH_TEST_ORIGIN || "http://127.0.0.1:5173");
  assert(["127.0.0.1", "localhost"].includes(origin.hostname));
  const context = await chromium.launchPersistentContext("", {
    channel: process.env.PUSH_TEST_CHANNEL || "chrome",
    headless: true,
    permissions: ["notifications"],
    ignoreDefaultArgs: ["--disable-background-networking"]
  });
  try {
    const page = await context.newPage();
    await page.goto(origin.origin);
    assert.equal(new URL(page.url()).origin, origin.origin);
    const registration = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      return reg.scope;
    });
    assert.equal(registration, origin.origin + "/");
    const title = "GoRent test " + randomUUID();
    const body = JSON.stringify({ title, body: "Kiểm tra thông báo trên hồ sơ trình duyệt thử" });
    if (process.argv.includes("--local")) {
      const cdp = await context.newCDPSession(page);
      let registrationId;
      cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
        registrationId = registrations.find((r) => r.scopeURL === registration)?.registrationId;
      });
      await cdp.send("ServiceWorker.enable");
      for (let i = 0; !registrationId && i < 30; i++) await new Promise((r) => setTimeout(r, 100));
      assert(registrationId);
      await cdp.send("ServiceWorker.deliverPushMessage", {
        origin: origin.origin,
        registrationId,
        data: body
      });
    } else {
      console.log("Registering fresh browser with push provider");
      const subscription = await Promise.race([
        page.evaluate(async (key) => {
          const reg = await navigator.serviceWorker.ready;
          return (
            await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
          ).toJSON();
        }, process.env.WEB_PUSH_PUBLIC_KEY),
        new Promise((_, reject) => setTimeout(() => reject(Error("timeout")), 75000).unref())
      ]);
      assert.equal(new URL(subscription.endpoint).hostname, "fcm.googleapis.com");
      webPush.setVapidDetails(
        process.env.WEB_PUSH_SUBJECT || "mailto:admin@gorent.local",
        process.env.WEB_PUSH_PUBLIC_KEY,
        process.env.WEB_PUSH_PRIVATE_KEY
      );
      await webPush.sendNotification(subscription, body, { timeout: 10000, TTL: 30 });
      console.log("Provider accepted test message");
    }
    await page.waitForFunction(
      async (title) =>
        (await (await navigator.serviceWorker.ready).getNotifications()).some((n) => n.title === title),
      title,
      { timeout: 15000 }
    );
    console.log(
      process.argv.includes("--local")
        ? "PASS Chrome service worker (local injection)"
        : "PASS provider to Chrome"
    );
  } finally {
    await context.close();
  }
}
main().catch((e) => {
  console.error(
    "Push verification failed",
    e.statusCode || e.name,
    String(e.message).match(
      /(?:AbortError|Registration failed|push service error|timeout|NotAllowedError|InvalidAccessError)/i
    )?.[0] || ""
  );
  process.exitCode = 1;
});
