import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { QueueEvents } from "bullmq";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "../config/env";
import { enqueueOperation, operationsQueueName, operationsQueue } from "../config/queue";
import { connectRedis, withDistributedLock, redis } from "../config/redis";
import { signedUploadUrl, signedDownloadUrl, verifyUploadedDocument } from "./object-storage.service";

async function verifyQueue() {
  assert(env.redisUrl);
  const client = await connectRedis();
  assert.equal(await client?.ping(), "PONG");
  const challenge = randomUUID();
  await withDistributedLock(challenge, 10000, async () => {
    assert.equal(await withDistributedLock(challenge, 10000, async () => true), null);
  });
  assert.equal(await withDistributedLock(challenge, 10000, async () => true), true);
  console.log("PASS Redis PING, lock exclusion and release");
  const events = new QueueEvents(operationsQueueName, { connection: { url: env.redisUrl } });
  try {
    await events.waitUntilReady();
    const job = await enqueueOperation("health.check", { challenge });
    assert(job);
    const result = await job.waitUntilFinished(events, 12000);
    assert.equal(result.challenge, challenge);
    console.log("PASS BullMQ worker round trip");
  } finally {
    await events.close();
  }
}
async function verifyStorage() {
  assert(env.objectStorageEndpoint && env.objectStorageAccessKey && env.objectStorageSecretKey);
  const client = new S3Client({
    endpoint: env.objectStorageEndpoint,
    region: env.objectStorageRegion,
    forcePathStyle: env.objectStorageForcePathStyle,
    credentials: { accessKeyId: env.objectStorageAccessKey, secretAccessKey: env.objectStorageSecretKey }
  });
  const key = "health/" + randomUUID() + ".txt";
  const payload = randomUUID();
  const mimeType = "text/plain";
  const doc = { objectKey: key, fileSize: payload.length, mimeType };
  const upload = await signedUploadUrl(key, mimeType, payload.length);
  const download = await signedDownloadUrl(key);
  const response = await fetch(upload, {
    method: "PUT",
    body: payload,
    headers: { "Content-Type": mimeType, "If-None-Match": "*" },
    redirect: "error",
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw Error("PUT HTTP " + response.status);
  try {
    const duplicate = await fetch(upload, {
      method: "PUT",
      headers: { "Content-Type": mimeType, "If-None-Match": "*" },
      body: randomUUID()
    });
    assert.equal(duplicate.status, 412);
    await duplicate.body?.cancel();
    await verifyUploadedDocument(doc);
    await assert.rejects(verifyUploadedDocument({ ...doc, fileSize: payload.length + 1 }), {
      code: "DOCUMENT_UPLOAD_INVALID"
    });
    assert.equal(await (await fetch(download)).text(), payload);
    const unsigned = await fetch(download.split("?")[0]);
    assert([401, 403].includes(unsigned.status));
    await unsigned.body?.cancel();
  } finally {
    await client.send(new DeleteObjectCommand({ Bucket: env.objectStorageBucket, Key: key }));
    client.destroy();
  }
  await assert.rejects(verifyUploadedDocument(doc), { code: "DOCUMENT_UPLOAD_INVALID" });
  console.log("PASS private S3 PUT, GET, content, size, anonymous denial and cleanup");
}
setTimeout(() => {
  console.error("Timed out");
  process.exit(1);
}, 40000).unref();
async function main() {
  for (const [name, run] of [
    ["Redis", verifyQueue],
    ["Storage", verifyStorage]
  ] as const) {
    try {
      await run();
    } catch (e) {
      console.error(
        name,
        "FAILED",
        e instanceof Error ? e.name : "error",
        (e as { $metadata?: { httpStatusCode: number } }).$metadata?.httpStatusCode ?? ""
      );
      process.exitCode = 1;
    }
  }
  await operationsQueue?.close();
  redis?.disconnect();
}
void main();
