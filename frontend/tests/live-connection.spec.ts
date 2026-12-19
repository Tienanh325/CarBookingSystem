import { expect, test, type Page } from "@playwright/test";
import { watchRentalRoom } from "../src/services/rentalRooms";

async function openProfile(page: Page, expired = false) {
  const response = await page.request.post("/api/auth/login", {
    data: { phone: "0911111111", password: "Customer@123", portal: "CUSTOMER" }
  });
  expect(response.ok()).toBeTruthy();
  const { data } = await response.json();
  if (expired) data.tokens.accessToken = "expired-for-test";
  await page.goto("/login");
  await page.evaluate((auth) => sessionStorage.setItem("gorent.session", JSON.stringify(auth)), data);
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Thông tin cá nhân" })).toBeVisible();
}

test("rental consumers share one subscription and only active rooms rejoin after a network loss", () => {
  const events: string[] = [];
  const listeners = new Set<() => void>();
  const socket = {
    connected: false,
    on: (_: string, handler: () => void) => listeners.add(handler),
    off: (_: string, handler: () => void) => listeners.delete(handler),
    emit: (event: string, id: string) => events.push(event + "/" + id)
  };
  const detail = watchRentalRoom(socket, "active");
  const chat = watchRentalRoom(socket, "active");
  const old = watchRentalRoom(socket, "old");
  old();
  expect(events).toEqual([]);
  socket.connected = true;
  listeners.forEach((handler) => handler());
  expect(events).toEqual(["join:rental/active"]);
  const other = watchRentalRoom(socket, "other");
  detail();
  socket.connected = false;
  other();
  socket.connected = true;
  listeners.forEach((handler) => handler());
  chat();
  expect(events).toEqual([
    "join:rental/active",
    "join:rental/other",
    "join:rental/active",
    "leave:rental/active"
  ]);
  expect(listeners.size).toBe(0);
});

test("a dropped WebSocket reconnects once and refreshes profile data without signing in again", async ({
  page
}) => {
  await page.addInitScript(() => {
    const NativeSocket = window.WebSocket;
    window.WebSocket = class extends NativeSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        if (new URL(this.url).pathname === "/socket.io/") {
          window.addEventListener("test:drop-transport", () => this.close(), { once: true });
        }
      }
    };
  });
  let connections = 0;
  let refreshes = 0;
  page.on("websocket", (ws) => {
    if (new URL(ws.url()).pathname === "/socket.io/")
      ws.on("framereceived", ({ payload }) => {
        if (String(payload).startsWith("40{")) connections++;
      });
  });
  page.on("request", (req) => {
    if (req.url().endsWith("/auth/refresh-token")) refreshes++;
  });
  await openProfile(page);
  await expect.poll(() => connections).toBe(1);
  let reloaded = false;
  page.on("response", (response) => {
    if (connections === 2 && response.url().endsWith("/auth/me") && response.ok()) reloaded = true;
  });
  await page.evaluate(() => window.dispatchEvent(new Event("test:drop-transport")));
  await expect.poll(() => connections, { timeout: 10000 }).toBe(2);
  await expect.poll(() => reloaded).toBe(true);
  await expect(page).toHaveURL(/\/profile$/);
  expect(refreshes).toBe(0);
});

test("a blocked WebSocket handshake falls back to authenticated HTTP polling", async ({ page }) => {
  await page.addInitScript(() => {
    window.WebSocket = new Proxy(window.WebSocket, {
      construct(target, args) {
        if (new URL(String(args[0])).pathname !== "/socket.io/") return Reflect.construct(target, args);
        const blocked = { onerror: null as null | ((event: Event) => void), close() {} };
        queueMicrotask(() => blocked.onerror?.(new Event("error")));
        return blocked;
      }
    });
  });
  let authenticated = false;
  page.on("response", async (response) => {
    const url = new URL(response.url());
    if (
      url.pathname !== "/socket.io/" ||
      url.searchParams.get("transport") !== "polling" ||
      response.request().method() !== "GET" ||
      !response.ok()
    )
      return;
    if ((await response.text()).startsWith("40{")) authenticated = true;
  });
  await openProfile(page);
  // The handshake wait excludes login and the initial navigation on a cold server.
  await expect.poll(() => authenticated, { timeout: 15000 }).toBe(true);
  await expect(page.getByLabel("Họ và tên")).not.toHaveValue("");
});

test("a realtime update during a slow profile read schedules one follow-up without cancelling the read", async ({
  page
}) => {
  let connections = 0;
  page.on("websocket", (ws) => {
    if (new URL(ws.url()).pathname !== "/socket.io/") return;
    ws.on("framereceived", ({ payload }) => {
      if (String(payload).startsWith("40{")) connections++;
    });
  });
  await openProfile(page);
  await expect.poll(() => connections).toBe(1);
  await expect(page.getByLabel("Họ và tên")).not.toHaveValue("");
  const resume = () =>
    page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reads = 0;
  await page.route("**/api/auth/me", async (route) => {
    if (++reads === 1) await hold;
    await route.continue();
  });
  try {
    await resume();
    await expect.poll(() => connections).toBe(2);
    await expect.poll(() => reads).toBe(1);
    await resume();
    await expect.poll(() => connections).toBe(3);
    // Keep the request in flight beyond the 250 ms event coalescing window.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(reads).toBe(1);
  } finally {
    release();
  }
  await expect.poll(() => reads).toBe(2);
  await expect(page.getByLabel("Họ và tên")).not.toHaveValue("");
});

test("a temporary refresh failure keeps the session and reconnects when online", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/auth/refresh-token", async (route) => {
    if (++attempts === 1) return route.fulfill({ status: 503, json: { success: false } });
    return route.continue();
  });
  const unavailable = page.waitForResponse(
    (res) => res.url().endsWith("/auth/refresh-token") && res.status() === 503
  );
  await openProfile(page, true);
  await unavailable;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => attempts, { timeout: 10000 }).toBe(2);
  await expect(page.getByLabel("Họ và tên")).not.toHaveValue("");
  await expect(page).toHaveURL(/\/profile$/);
});

test("a refresh arriving after logout cannot restore the old session", async ({ page }) => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/auth/refresh-token", async (route) => {
    const response = await route.fetch();
    await hold;
    await route.fulfill({ response });
  });
  const started = page.waitForRequest("**/api/auth/refresh-token");
  const refreshed = page.waitForResponse("**/api/auth/refresh-token");
  await openProfile(page, true);
  await started;
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/login/);
  release();
  const response = await refreshed;
  expect(response.status()).toBe(200);
  await response.finished();
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => sessionStorage.getItem("gorent.session"))).toBeNull();
});

test("one authenticated connection per page, including page cache restore and logout", async ({
  page
}, testInfo) => {
  let opened = 0;
  const ports = new Set<string>();
  let authenticated = 0;
  let closed = 0;
  let ping = false;
  let pong = false;
  page.on("websocket", (ws) => {
    if (new URL(ws.url()).pathname !== "/socket.io/") return;
    opened++;
    ports.add(new URL(ws.url()).port);
    ws.on("framereceived", ({ payload }) => {
      if (String(payload).startsWith("40{")) authenticated++;
      if (payload === "2") ping = true;
    });
    ws.on("framesent", ({ payload }) => {
      if (ping && payload === "3") pong = true;
    });
    ws.on("close", () => closed++);
  });
  if (testInfo.config.metadata.viaProxy) test.setTimeout(90000);
  await openProfile(page);
  await expect.poll(() => authenticated).toBe(1);
  if (testInfo.config.metadata.viaProxy) {
    // Wait for a real Engine.IO heartbeat before simulating page suspension.
    await expect.poll(() => pong, { timeout: 40000, intervals: [500, 1000] }).toBe(true);
    expect(closed).toBe(0);
  }
  expect(opened).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await expect.poll(() => closed).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect.poll(() => authenticated).toBe(2);
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect.poll(() => closed).toBe(2);
  expect(opened).toBe(2);
  if (testInfo.config.metadata.viaProxy) {
    expect([...ports]).toEqual([new URL(page.url()).port]);
  } else if (process.env.PLAYWRIGHT_SKIP_WEB_SERVER !== "1") {
    expect([...ports]).toEqual([process.env.PLAYWRIGHT_API_PORT ?? "4000"]);
  }
  expect(await page.evaluate(() => sessionStorage.getItem("gorent.session"))).toBeNull();
});
