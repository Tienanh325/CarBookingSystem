import { afterEach, expect, it, vi } from "vitest";
import { signedUploadUrl, verifyUploadedDocument } from "../src/integrations/object-storage.service";

vi.mock("../src/config/env", () => ({
  env: {
    objectStorageEndpoint: "http://127.0.0.1:9000",
    objectStorageRegion: "us-east-1",
    objectStorageBucket: "test",
    objectStorageAccessKey: "test",
    objectStorageSecretKey: "test",
    objectStorageForcePathStyle: true
  }
}));

afterEach(() => vi.unstubAllGlobals());

it("binds the upload size and write-once condition to the signature", async () => {
  const url = new URL(await signedUploadUrl("test.png", "image/png", 10));
  const headers = url.searchParams.get("X-Amz-SignedHeaders")?.split(";");
  expect(headers).toEqual(expect.arrayContaining(["content-length", "if-none-match"]));
  expect(url.searchParams.get("X-Amz-Expires")).toBe("900");
});

it.each([
  [404, "image/png", "10"],
  [200, "image/png", "11"],
  [200, "application/pdf", "10"]
] as const)("rejects status %i, type %s, length %s", async (status, type, length) => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(null, {
        status,
        headers: { "Content-Type": type, "Content-Length": length }
      })
    )
  );
  await expect(
    verifyUploadedDocument({ objectKey: "test.png", fileSize: 10, mimeType: "image/png" })
  ).rejects.toMatchObject({ code: "DOCUMENT_UPLOAD_INVALID" });
});
