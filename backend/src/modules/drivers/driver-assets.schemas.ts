import { z } from "zod";

export const assetIdSchema = z.object({ id: z.string().uuid() });

export const documentUploadUrlSchema = z.object({
  type: z.enum(["DRIVER_LICENSE", "IDENTITY", "CRIMINAL_RECORD", "HEALTH_CHECK"]),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(["image/jpeg", "image/png", "application/pdf"]),
  fileSize: z
    .number()
    .int()
    .min(1)
    .max(10 * 1024 * 1024),
  expiresAt: z.string().datetime().optional()
});

export const reviewDocumentSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().trim().min(3).max(500).optional()
});

export const reviewVehicleSchema = z
  .object({
    status: z.enum(["APPROVED", "REJECTED", "SUSPENDED"]),
    reason: z.string().trim().min(3).max(500).optional()
  })
  .refine((v) => v.status !== "REJECTED" || Boolean(v.reason), "Hãy nhập lý do từ chối xe.");

export const assetListSchema = z.object({
  search: z.string().trim().optional(),
  status: z.string().optional(),
  ownershipType: z.enum(["PLATFORM", "PARTNER"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});
