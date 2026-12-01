import { z } from "zod";

export const registerDriverSchema = z.object({
  licenseNumber: z.string().trim().min(4).max(40),
  licenseClass: z.string().trim().min(1).max(20).default("B2"),
  identityNumber: z.string().trim().min(6).max(30),
  employmentType: z.enum(["COMPANY_STAFF", "FREELANCE_PARTNER"]).default("FREELANCE_PARTNER")
});

export const updateDriverSchema = z.object({
  licenseNumber: z.string().trim().min(4).max(40).optional(),
  licenseClass: z.string().trim().min(1).max(20).optional(),
  identityNumber: z.string().trim().min(6).max(30).optional()
});

export const updateLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().min(0).max(360).optional(),
  speed: z.number().min(0).max(200).optional()
});

export const availableDriversQuerySchema = z.object({
  pickupAt: z.coerce.date().optional(),
  returnAt: z.coerce.date().optional(),
  transmission: z.enum(["AUTO", "MANUAL"]).optional(),
  englishSpeaking: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((v) => v === true || v === "true")
    .optional()
});

export const rentalParamSchema = z.object({
  id: z.string().uuid()
});
