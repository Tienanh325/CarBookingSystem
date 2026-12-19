import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../config/env";
import { ApiError } from "../utils/api-error";

const configured = Boolean(
  env.objectStorageEndpoint && env.objectStorageAccessKey && env.objectStorageSecretKey
);
const client = configured
  ? new S3Client({
      endpoint: env.objectStorageEndpoint,
      requestChecksumCalculation: "WHEN_REQUIRED",
      region: env.objectStorageRegion,
      forcePathStyle: env.objectStorageForcePathStyle,
      credentials: {
        accessKeyId: env.objectStorageAccessKey!,
        secretAccessKey: env.objectStorageSecretKey!
      }
    })
  : null;

export function isObjectStorageConfigured() {
  return configured;
}

function storage() {
  if (!client) throw new ApiError(503, "OBJECT_STORAGE_NOT_CONFIGURED", "Object storage chua duoc cau hinh");
  return client;
}

export async function signedUploadUrl(key: string, contentType: string, contentLength: number) {
  return getSignedUrl(
    storage(),
    new PutObjectCommand({
      Bucket: env.objectStorageBucket,
      Key: key,
      IfNoneMatch: "*",
      ContentType: contentType,
      ContentLength: contentLength
    }),
    { expiresIn: 15 * 60 }
  );
}

export async function signedDownloadUrl(key: string) {
  return getSignedUrl(storage(), new GetObjectCommand({ Bucket: env.objectStorageBucket, Key: key }), {
    expiresIn: 5 * 60
  });
}

export async function verifyUploadedDocument(doc: {
  objectKey: string | null;
  fileSize: number | null;
  mimeType: string | null;
}) {
  if (!doc.objectKey) return;
  const response = await fetch(await signedDownloadUrl(doc.objectKey), {
    redirect: "error",
    signal: AbortSignal.timeout(10000)
  });
  await response.body?.cancel();
  if (
    !response.ok ||
    !doc.fileSize ||
    Number(response.headers.get("content-length")) !== doc.fileSize ||
    !doc.mimeType ||
    response.headers.get("content-type")?.split(";")[0] !== doc.mimeType
  ) {
    throw new ApiError(409, "DOCUMENT_UPLOAD_INVALID", "Tệp chưa tải lên hoặc sai dung lượng, định dạng");
  }
}

export function storageReference(key: string) {
  return configured
    ? `s3://${env.objectStorageBucket}/${key}`
    : `https://placehold.co/800x480/png?text=${encodeURIComponent(key.split("/").pop() ?? "document")}`;
}
export async function putEvidence(key: string, data: Buffer, mimeType: string) {
  try {
    const response = await fetch(await signedUploadUrl(key, mimeType, data.length), {
      method: "PUT",
      headers: { "Content-Type": mimeType, "If-None-Match": "*" },
      body: new Uint8Array(data),
      redirect: "error",
      signal: AbortSignal.timeout(20000)
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error();
  } catch {
    throw new ApiError(503, "UPLOAD_FAILED", "Không lưu được tệp vào kho lưu trữ. Vui lòng thử lại.");
  }
}
