import { z } from "zod";

const pointSchema = z.object({
  address: z.string().trim().min(3).max(191),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180)
});

export const estimateRentalSchema = z.object({
  vehicleId: z.string().uuid(),
  pickupAt: z.coerce.date(),
  returnAt: z.coerce.date(),
  rentalMode: z.enum(["SELF_DRIVE", "WITH_DRIVER"]).default("SELF_DRIVE"),
  pickupMethod: z.enum(["SELF_PICKUP", "DELIVERY"]).default("SELF_PICKUP"),
  deliveryPoint: pointSchema.optional(),
  promotionCode: z.string().trim().min(1).max(40).optional(),
  includeTripInsurance: z.boolean().default(false)
});

export const createRentalSchema = estimateRentalSchema.extend({
  returnPoint: pointSchema.optional(),
  preferredDriverId: z.string().uuid().optional(),
  paymentMethod: z.enum(["CASH", "WALLET", "VIETQR"]).default("WALLET")
});

export const rentalIdParamSchema = z.object({
  id: z.string().uuid()
});

export const listRentalsQuerySchema = z.object({
  as: z.enum(["customer", "owner", "driver"]).optional()
});

export const confirmCheckInSchema = z.object({
  pin: z
    .string()
    .regex(/^\d{4}$/)
    .optional()
});

export const checkInPayloadSchema = z.object({
  odometerKm: z.number().int().min(0).max(2_000_000),
  fuelLevelPct: z.number().int().min(0).max(100),
  conditionNotes: z.string().trim().max(2000).optional(),
  pin: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
  photos: z
    .array(
      z.object({
        angle: z.string().trim().min(2).max(40).default("EXTERIOR"),
        fileUrl: z.string().trim().url()
      })
    )
    .max(12)
    .default([])
});

export const extraChargeInputSchema = z.object({
  category: z.enum([
    "CLEANING_FEE",
    "DAMAGE_FEE",
    "TOLL_AND_FINE",
    "FUEL_SHORTAGE",
    "OVERAGE_KM",
    "LATE_RETURN"
  ]),
  description: z.string().trim().min(2).max(500),
  quantity: z.number().positive().default(1),
  unitPrice: z.number().int().min(0),
  taxable: z.boolean().optional(),
  beneficiary: z.enum(["PLATFORM", "OWNER", "DRIVER", "THIRD_PARTY"]).optional(),
  evidenceUrls: z.array(z.string().trim().url()).max(6).optional()
});

export const checkOutPayloadSchema = z.object({
  odometerKm: z.number().int().min(0).max(2_000_000),
  fuelLevelPct: z.number().int().min(0).max(100),
  actualReturnAt: z.coerce.date().optional(),
  conditionNotes: z.string().trim().max(2000).optional(),
  photos: z
    .array(
      z.object({
        angle: z.string().trim().min(2).max(40).default("EXTERIOR"),
        fileUrl: z.string().trim().url()
      })
    )
    .max(12)
    .default([]),
  extraCharges: z.array(extraChargeInputSchema).max(20).default([])
});

export const requestExtensionSchema = z.object({
  newReturnAt: z.coerce.date(),
  note: z.string().trim().max(500).optional()
});

export const disputeRentalSchema = z.object({
  reason: z.string().trim().min(5).max(500),
  chargeIds: z.array(z.string().uuid()).optional()
});

export const cancelRentalSchema = z.object({
  reason: z.string().trim().min(3).max(191)
});

export const rateRentalSchema = z.object({
  vehicleScore: z.number().int().min(1).max(5),
  serviceScore: z.number().int().min(1).max(5).default(5),
  comment: z.string().trim().max(500).optional()
});
