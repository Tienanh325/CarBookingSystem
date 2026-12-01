import { z } from "zod";

export const idParamSchema = z.object({ id: z.string().uuid() });
export const blockParamSchema = z.object({ id: z.string().uuid(), blockId: z.string().uuid() });

export const registerOwnerSchema = z.object({
  businessName: z.string().trim().min(2).max(150).optional(),
  identityNumber: z.string().trim().min(6).max(40),
  taxCode: z.string().trim().min(5).max(40).optional(),
  taxProfileType: z.enum(["INDIVIDUAL", "BUSINESS"]).default("INDIVIDUAL")
});

export const updateOwnerSchema = registerOwnerSchema.partial();

export const createVehicleSchema = z.object({
  vehicleTypeId: z.string().uuid(),
  plateNumber: z
    .string()
    .trim()
    .min(5)
    .max(20)
    .transform((v) => v.toUpperCase()),
  brand: z.string().trim().min(2).max(80),
  model: z.string().trim().min(1).max(80),
  year: z.number().int().min(2000).max(2030).default(2024),
  color: z.string().trim().max(40).optional(),
  transmission: z.enum(["AUTO", "MANUAL"]).default("AUTO"),
  fuelType: z.enum(["GASOLINE", "DIESEL", "ELECTRIC", "HYBRID"]).default("GASOLINE"),
  seats: z.number().int().min(1).max(45).default(4),
  supportedModes: z.enum(["SELF_DRIVE", "WITH_DRIVER", "BOTH"]).default("BOTH"),
  supportsDelivery: z.boolean().default(true),
  hourlyRate: z.number().int().min(10_000),
  dailyRate: z.number().int().min(50_000),
  driverHourlyRate: z.number().int().min(0).default(50_000),
  driverDailyRate: z.number().int().min(0).default(350_000),
  bookingDepositRate: z.number().min(0.1).max(1).default(0.3),
  securityDepositAmount: z.number().int().min(0).default(3_000_000),
  dailyKmLimit: z.number().int().min(50).max(2000).nullable().optional(),
  overageFeePerKm: z.number().int().min(0).default(3000),
  lateFeePerHour: z.number().int().min(0).default(100_000),
  deliveryFeePerKm: z.number().int().min(0).default(15_000),
  bufferMinutes: z.number().int().min(0).max(720).default(60),
  pickupAddress: z.string().trim().min(5).max(191),
  pickupLat: z.number().min(-90).max(90).optional(),
  pickupLng: z.number().min(-180).max(180).optional(),
  description: z.string().trim().max(2000).optional(),
  features: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  imageUrl: z.string().trim().url().optional()
});

export const updateVehicleSchema = createVehicleSchema.partial().extend({
  isActive: z.boolean().optional()
});

export const addVehicleImageSchema = z.object({
  angle: z.string().trim().min(2).max(40).default("EXTERIOR"),
  imageUrl: z.string().trim().url(),
  sortOrder: z.number().int().min(0).max(20).default(0)
});

export const addVehicleDocumentSchema = z.object({
  type: z.enum(["VEHICLE_REGISTRATION", "INSPECTION", "INSURANCE"]),
  fileUrl: z.string().trim().url().optional(),
  fileName: z.string().trim().min(1).max(255).optional(),
  expiresAt: z.coerce.date().optional()
});

export const createBlockSchema = z
  .object({
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    reason: z.enum(["MAINTENANCE", "OWNER_USE", "REPAIR", "OTHER"]).default("OWNER_USE"),
    note: z.string().trim().max(255).optional()
  })
  .refine((v) => v.endAt > v.startAt, "endAt phai sau startAt");

export const confirmRentalSchema = z.object({
  approve: z.boolean(),
  reason: z.string().trim().min(3).max(191).optional()
});

export const reviewExtensionSchema = z.object({
  approve: z.boolean(),
  note: z.string().trim().max(500).optional()
});
