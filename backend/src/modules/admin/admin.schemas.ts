import { z } from "zod";

export const listQuerySchema = z.object({
  search: z.string().optional(),
  status: z.string().optional(),
  ownershipType: z.enum(["PLATFORM", "PARTNER"]).optional(),
  rentalMode: z.enum(["SELF_DRIVE", "WITH_DRIVER", "DRIVER_ONLY"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const idParamSchema = z.object({
  id: z.string().uuid()
});

export const updateUserStatusSchema = z.object({
  status: z.enum(["ACTIVE", "LOCKED", "DELETED"])
});

export const rejectReasonSchema = z.object({
  reason: z.string().trim().min(3).max(255)
});

export const assignDriverSchema = z.object({
  driverId: z.string().uuid()
});

export const resolveDisputeSchema = z.object({
  note: z.string().trim().min(3).max(500),
  resolutions: z
    .array(
      z.object({
        chargeId: z.string().uuid(),
        status: z.enum(["CONFIRMED", "WAIVED", "RESOLVED"]),
        adjustedAmount: z.number().int().min(0).optional(),
        note: z.string().trim().max(500).optional()
      })
    )
    .default([])
});

export const createVehicleTypeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(100),
  category: z.enum(["MOTORBIKE", "CAR"]).default("CAR"),
  capacity: z.number().int().min(1).max(50),
  requiredLicenseClass: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .transform((v) => v.toUpperCase()),
  defaultHourlyRate: z.number().int().min(0),
  defaultDailyRate: z.number().int().min(0),
  defaultDeposit: z.number().int().min(0),
  isActive: z.boolean().default(true)
});

export const updateVehicleTypeSchema = createVehicleTypeSchema.partial();

export const createOperatingExpenseSchema = z.object({
  vehicleId: z.string().uuid().nullable().optional(),
  rentalId: z.string().uuid().nullable().optional(),
  category: z.enum([
    "VEHICLE_MAINTENANCE",
    "VEHICLE_INSURANCE",
    "VEHICLE_REGISTRATION",
    "VEHICLE_REPAIR",
    "VEHICLE_CLEANING",
    "PARKING_FEE",
    "PROMO_SUBSIDY",
    "PAYMENT_GATEWAY_FEE",
    "CLAIM_SUPPORT",
    "OTHER"
  ]),
  amount: z.number().int().positive(),
  incurredAt: z.coerce.date().optional(),
  description: z.string().trim().min(3).max(500),
  receiptUrl: z.string().trim().url().nullable().optional()
});

export const expenseListQuerySchema = z.object({
  vehicleId: z.string().uuid().optional(),
  category: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const financeReportSchema = z.object({
  period: z.enum(["day", "month"]),
  date: z.string().regex(/^\d{4}-\d{2}(?:-\d{2})?$/)
});
