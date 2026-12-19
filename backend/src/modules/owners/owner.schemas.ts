import { uploadProofSchema } from "../../integrations/evidence";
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

const vehicleFields = z.object({
  vehicleTypeId: z.string().uuid(),
  plateNumber: z
    .string()
    .trim()
    .min(5)
    .max(20)
    .transform((v) => v.toUpperCase()),
  brand: z.string().trim().min(2).max(80),
  model: z.string().trim().min(1).max(80),
  year: z.number().int().min(2000).max(2030),
  color: z.string().trim().max(40).optional(),
  transmission: z.enum(["AUTO", "MANUAL"]),
  fuelType: z.enum(["GASOLINE", "DIESEL", "ELECTRIC", "HYBRID"]),
  seats: z.number().int().min(1).max(45),
  supportedModes: z.enum(["SELF_DRIVE", "WITH_DRIVER", "BOTH"]),
  supportsDelivery: z.boolean(),
  hourlyRate: z.number().int().min(10_000),
  dailyRate: z.number().int().min(50_000),
  driverHourlyRate: z.number().int().min(0),
  driverDailyRate: z.number().int().min(0),
  bookingDepositRate: z.number().min(0.1).max(1),
  securityDepositAmount: z.number().int().min(0),
  dailyKmLimit: z.number().int().min(50).max(2000).nullable().optional(),
  overageFeePerKm: z.number().int().min(0),
  lateFeePerHour: z.number().int().min(0),
  deliveryFeePerKm: z.number().int().min(0),
  bufferMinutes: z.number().int().min(0).max(720),
  pickupAddress: z.string().trim().min(5).max(191),
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  description: z.string().trim().max(2000).optional(),
  features: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  imageUrl: z.string().trim().url().optional()
});

export const createVehicleSchema = vehicleFields.extend({
  year: vehicleFields.shape.year.default(2024),
  transmission: vehicleFields.shape.transmission.default("AUTO"),
  fuelType: vehicleFields.shape.fuelType.default("GASOLINE"),
  seats: vehicleFields.shape.seats.default(4),
  supportedModes: vehicleFields.shape.supportedModes.default("BOTH"),
  supportsDelivery: vehicleFields.shape.supportsDelivery.default(true),
  driverHourlyRate: vehicleFields.shape.driverHourlyRate.default(50_000),
  driverDailyRate: vehicleFields.shape.driverDailyRate.default(350_000),
  bookingDepositRate: vehicleFields.shape.bookingDepositRate.default(0.3),
  securityDepositAmount: vehicleFields.shape.securityDepositAmount.default(3_000_000),
  overageFeePerKm: vehicleFields.shape.overageFeePerKm.default(3000),
  lateFeePerHour: vehicleFields.shape.lateFeePerHour.default(100_000),
  deliveryFeePerKm: vehicleFields.shape.deliveryFeePerKm.default(15_000),
  bufferMinutes: vehicleFields.shape.bufferMinutes.default(60)
});

// Defaults belong to creation only. A partial update must not reset price, delivery or availability.
export const updateVehicleSchema = vehicleFields
  .partial()
  .extend({
    isActive: z.boolean().optional()
  })
  .superRefine(({ pickupAddress, pickupLat, pickupLng }, ctx) => {
    if (
      (pickupAddress !== undefined || pickupLat !== undefined || pickupLng !== undefined) &&
      (pickupLat === undefined || pickupLng === undefined)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pickupLat"],
        message: "Vui lòng nhập đủ vĩ độ và kinh độ của điểm nhận xe."
      });
    }
  });

export const addVehicleImageSchema = z.object({
  angle: z.string().trim().min(2).max(40).default("EXTERIOR"),
  upload: uploadProofSchema,
  sortOrder: z.number().int().min(0).max(20).default(0)
});

export const addVehicleDocumentSchema = z
  .object({
    type: z.enum(["VEHICLE_REGISTRATION", "INSPECTION", "INSURANCE"]),
    upload: uploadProofSchema,
    fileName: z.string().trim().min(1).max(255).optional(),
    expiresAt: z.coerce.date().optional()
  })
  .refine(
    (v) => (v.expiresAt ? v.expiresAt > new Date() : v.type === "VEHICLE_REGISTRATION"),
    "Hãy nhập hạn đăng kiểm hoặc bảo hiểm còn hiệu lực."
  );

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
