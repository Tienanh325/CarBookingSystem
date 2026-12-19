import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { raw } from "express";
import { z } from "zod";
import { env } from "../config/env";
import { ApiError } from "../utils/api-error";
import { putEvidence, storageReference } from "./object-storage.service";

export const evidenceBody = raw({
  type: ["image/png", "image/jpeg", "application/pdf"],
  limit: "5mb",
  inflate: false
});
export const uploadProofSchema = z.object({
  key: z.string().max(400),
  size: z.number().int().positive().max(5242880),
  mimeType: z.enum(["image/png", "image/jpeg", "application/pdf"]),
  expires: z.number().int(),
  signature: z.string().length(64)
});
type Receipt = z.infer<typeof uploadProofSchema>;
function sign({ key, size, mimeType, expires }: Omit<Receipt, "signature">) {
  return createHmac("sha256", env.rentalPinSecret)
    .update(JSON.stringify(["upload-v1", key, size, mimeType, expires]))
    .digest("hex");
}
export function checkFile(
  data: Buffer,
  type: string,
  allowPdf: boolean
): asserts type is Receipt["mimeType"] {
  if (!Buffer.isBuffer(data) || data.length < 16 || data.length > 5242880)
    throw new ApiError(422, "FILE_INVALID", "Hãy chọn tệp hợp lệ, tối đa 5 MB.");
  if (
    type === "image/png" &&
    data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" &&
    data.subarray(-8, -4).toString() === "IEND"
  )
    return;
  if (
    type === "image/jpeg" &&
    data.subarray(0, 3).toString("hex") === "ffd8ff" &&
    data.subarray(-2).toString("hex") === "ffd9"
  )
    return;
  if (
    allowPdf &&
    type === "application/pdf" &&
    data.subarray(0, 5).toString() === "%PDF-" &&
    data.subarray(-1024).includes("%%EOF")
  )
    return;
  throw new ApiError(
    422,
    "FILE_INVALID",
    allowPdf ? "Chọn tệp ảnh JPEG, PNG hoặc tài liệu PDF hợp lệ." : "Chọn ảnh JPEG hoặc PNG hợp lệ."
  );
}
export async function uploadEvidence(scope: string, data: Buffer, mimeType: string, allowPdf = false) {
  checkFile(data, mimeType, allowPdf);
  const key = scope + "/" + randomUUID();
  await putEvidence(key, data, mimeType);
  const receipt = { key, size: data.length, mimeType, expires: Date.now() + 3600000 };
  return { ...receipt, signature: sign(receipt) };
}
export function verifyEvidence(scope: string, receipt: Receipt, allowPdf = false) {
  const parsed = uploadProofSchema.safeParse(receipt);
  if (
    !parsed.success ||
    !receipt.key.startsWith(scope + "/") ||
    receipt.expires <= Date.now() ||
    (!allowPdf && receipt.mimeType === "application/pdf") ||
    !/^[0-9a-f]{64}$/.test(receipt.signature) ||
    !timingSafeEqual(Buffer.from(sign(receipt)), Buffer.from(receipt.signature))
  ) {
    throw new ApiError(
      422,
      "EVIDENCE_INVALID",
      "Tệp không đúng hồ sơ hoặc đã hết thời gian xác nhận. Hãy tải lại."
    );
  }
  return {
    objectKey: receipt.key,
    fileUrl: storageReference(receipt.key),
    fileSize: receipt.size,
    mimeType: receipt.mimeType
  };
}
export const inspectionPhotoSchema = uploadProofSchema.extend({
  angle: z.string().trim().min(2).max(40).default("EXTERIOR")
});
export type InspectionUpload = z.infer<typeof inspectionPhotoSchema>;
export function inspectionPhotos(
  id: string,
  user: string,
  stage: "CHECK_IN" | "CHECK_OUT",
  photos: InspectionUpload[]
) {
  if (!photos?.length || photos.length > 12 || new Set(photos.map((p) => p.key)).size !== photos.length)
    throw new ApiError(422, "PHOTOS_REQUIRED", "Cần từ 1 đến 12 ảnh khác nhau cho biên bản.");
  return photos.map((photo) => {
    const { objectKey, fileUrl } = verifyEvidence("rentals/" + id + "/" + stage + "/" + user, photo);
    return { angle: photo.angle, objectKey, fileUrl };
  });
}
