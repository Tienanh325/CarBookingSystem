import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { connectRedis } from "../config/redis";
import { fetchProviderTransactions } from "../modules/payments/reconciliation.service";
import { isObjectStorageConfigured, signedDownloadUrl } from "./object-storage.service";

async function check(name: string, configured: boolean, run: () => Promise<unknown>) {
  if (!configured) return { name, status: "SKIPPED" };
  try {
    await run();
    return { name, status: "PASS" };
  } catch {
    return { name, status: "FAIL" };
  }
}
async function main() {
  const key = process.env.OBJECT_STORAGE_PROBE_KEY;
  const end = new Date();
  const checks = await Promise.all([
    check("MySQL report tables", true, async () => {
      await prisma.$queryRaw`SELECT b.platform_net_revenue,t.created_at,e.incurred_at FROM rental_bookings b,customer_wallet_transactions t,operating_expenses e LIMIT 0`;
    }),
    check("Redis connection", !!env.redisUrl, async () => {
      const client = await connectRedis();
      if (!client || (await client.ping()) !== "PONG") throw Error();
    }),
    ...(process.argv.includes("--skip-vietqr")
      ? []
      : [
          check("VietQR reconciliation GET", !!env.vietQrReconciliationUrl, () =>
            fetchProviderTransactions(new Date(end.getTime() - 3600000), end)
          )
        ]),
    check("Object storage signed GET", !!key && isObjectStorageConfigured(), async () => {
      const response = await fetch(await signedDownloadUrl(key!), {
        signal: AbortSignal.timeout(10000),
        redirect: "error",
        headers: { Range: "bytes=0-0" }
      });
      await response.body?.cancel();
      if (!response.ok) throw Error();
    })
  ]);
  console.table(checks);
  const pushReady = Boolean(env.webPushPublicKey && env.webPushPrivateKey);
  console.log("Web Push:", pushReady ? "CONFIGURED (verify:push tests delivery)" : "SKIPPED");
  if (!process.argv.includes("--skip-vietqr")) console.log("VietQR IPN: external delivery untested");
  await prisma.$disconnect();
  process.exit(
    checks.some(
      (c) =>
        c.status === "FAIL" || (process.argv.includes("--strict") && (!pushReady || c.status === "SKIPPED"))
    )
      ? 1
      : 0
  );
}
setTimeout(() => {
  console.error("Integration check timed out");
  process.exit(1);
}, 22000).unref();
void main();
