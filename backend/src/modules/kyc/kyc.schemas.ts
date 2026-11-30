import { z } from "zod";

export const submitCustomerDocumentSchema = z.object({
  type: z.enum(["IDENTITY", "DRIVER_LICENSE"]),
  documentNumber: z.string().trim().min(5).max(60),
  licenseClass: z.string().trim().min(1).max(20).optional(),
  fileUrl: z.string().trim().url().optional(),
  fileName: z.string().trim().min(1).max(255).optional(),
  expiresAt: z.coerce.date().optional()
});

export const uploadCustomerDocumentUrlSchema = z.object({
  type: z.enum(["IDENTITY", "DRIVER_LICENSE"]),
  documentNumber: z.string().trim().min(5).max(60),
  licenseClass: z.string().trim().min(1).max(20).optional(),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(["image/jpeg", "image/png", "application/pdf"]),
  fileSize: z
    .number()
    .int()
    .min(1)
    .max(10 * 1024 * 1024),
  expiresAt: z.coerce.date().optional()
});

export const reviewCustomerDocumentSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().trim().min(3).max(500).optional()
});
