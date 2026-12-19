import { z } from "zod";
import { createVehicleSchema } from "../owners/owner.schemas";

export const createAdminVehicleSchema = createVehicleSchema.extend({
  ownerId: z.string().uuid().nullable().optional(),
  ownershipType: z.enum(["PLATFORM", "PARTNER"]).optional(),
  registrationStatus: z.enum(["PENDING", "APPROVED"]).default("APPROVED")
});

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
  version: z.number().int().nonnegative(),
  responsibility: z.enum(["CUSTOMER", "OWNER", "DRIVER", "PLATFORM", "SHARED", "NONE"]),
  cashReceived: z.boolean().optional(),
  missingResponseReason: z.string().trim().min(5).max(500).optional(),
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
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(["A1", "A2", "A", "B1", "B2", "B", "C", "D", "E"])),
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
    "OTHER",
    "FUEL_AND_ENERGY"
  ]),
  amount: z.number().int().positive(),
  incurredAt: z.coerce.date().optional(),
  description: z.string().trim().min(3).max(500),
  receiptUrl: z.string().trim().url().nullable().optional()
});

export const expenseListQuerySchema = z.object({
  search: z.string().trim().optional(),
  vehicleId: z.string().uuid().optional(),
  category: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const financeReportSchema = z.object({
  period: z.enum(["day", "month"]),
  date: z.string().regex(/^\d{4}-\d{2}(?:-\d{2})?$/)
});

export const updateDriverAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(9).max(15).optional(),
  email: z.string().trim().email().max(150).nullable().optional(),
  licenseNumber: z.string().trim().min(4).max(40).optional(),
  licenseClass: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .transform((v) => v.toUpperCase())
    .optional(),
  identityNumber: z
    .string()
    .trim()
    .regex(/^\d{12}$/, "So CCCD phai gom dung 12 chu so")
    .optional(),
  employmentType: z.enum(["COMPANY_STAFF", "FREELANCE_PARTNER"]).optional(),
  experienceYears: z.coerce.number().int().min(0).max(60).optional(),
  languages: z.string().trim().max(120).nullable().optional(),
  transmissionSupported: z.enum(["AUTO", "MANUAL", "BOTH"]).optional(),
  supportsPrivateDriver: z.boolean().optional(),
  privateHourlyRate: z.coerce.number().min(0).optional(),
  privateDailyRate: z.coerce.number().min(0).optional(),
  privateIntercityRate: z.coerce.number().min(0).optional(),
  bio: z.string().trim().max(500).nullable().optional()
});

export const updateOwnerAdminSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().min(9).max(15).optional(),
    email: z.string().trim().email().max(150).nullable().optional(),
    businessName: z.string().trim().max(150).nullable().optional(),
    identityNumber: z
      .string()
      .trim()
      .regex(/^(?:\d{10}|\d{12})$/, "So CCCD gom 12 chu so hoac so DKKD gom 10 chu so")
      .optional(),
    taxCode: z.string().trim().max(40).nullable().optional(),
    taxProfileType: z.enum(["INDIVIDUAL", "BUSINESS"]).optional(),
    commissionRate: z.coerce.number().min(0).max(1).nullable().optional()
  })
  .superRefine((data, ctx) => {
    if (data.taxProfileType && data.identityNumber) {
      const expected = data.taxProfileType === "BUSINESS" ? 10 : 12;
      if (data.identityNumber.length !== expected) {
        ctx.addIssue({
          code: "custom",
          path: ["identityNumber"],
          message:
            data.taxProfileType === "BUSINESS"
              ? "So DKKD doanh nghiep phai gom dung 10 chu so"
              : "So CCCD ca nhan phai gom dung 12 chu so"
        });
      }
    }
  });

export const createOwnerAdminSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(9).max(15),
    email: z.string().trim().email().max(150).nullable().optional(),
    password: z.string().min(6).max(100).optional(),
    businessName: z.string().trim().max(150).nullable().optional(),
    identityNumber: z
      .string()
      .trim()
      .regex(/^(?:\d{10}|\d{12})$/, "So CCCD gom 12 chu so hoac so DKKD gom 10 chu so"),
    taxCode: z.string().trim().max(40).nullable().optional(),
    taxProfileType: z.enum(["INDIVIDUAL", "BUSINESS"]).default("INDIVIDUAL"),
    commissionRate: z.coerce.number().min(0).max(1).nullable().optional(),
    verificationStatus: z.enum(["PENDING", "APPROVED"]).default("APPROVED")
  })
  .superRefine((data, ctx) => {
    const expected = data.taxProfileType === "BUSINESS" ? 10 : 12;
    if (data.identityNumber.length !== expected) {
      ctx.addIssue({
        code: "custom",
        path: ["identityNumber"],
        message:
          data.taxProfileType === "BUSINESS"
            ? "So DKKD doanh nghiep phai gom dung 10 chu so"
            : "So CCCD ca nhan phai gom dung 12 chu so"
      });
    }
  });

export const createDriverAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(9).max(15),
  email: z.string().trim().email().max(150).nullable().optional(),
  password: z.string().min(6).max(100).optional(),
  licenseNumber: z.string().trim().min(4).max(40),
  licenseClass: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .transform((v) => v.toUpperCase()),
  identityNumber: z
    .string()
    .trim()
    .regex(/^\d{12}$/, "So CCCD phai gom dung 12 chu so"),
  employmentType: z.enum(["COMPANY_STAFF", "FREELANCE_PARTNER"]).default("FREELANCE_PARTNER"),
  experienceYears: z.coerce.number().int().min(0).max(60).default(5),
  languages: z.string().trim().max(120).nullable().optional(),
  transmissionSupported: z.enum(["AUTO", "MANUAL", "BOTH"]).default("BOTH"),
  supportsPrivateDriver: z.boolean().default(true),
  privateHourlyRate: z.coerce.number().min(0).default(150000),
  privateDailyRate: z.coerce.number().min(0).default(1200000),
  privateIntercityRate: z.coerce.number().min(0).default(1500000),
  bio: z.string().trim().max(500).nullable().optional(),
  verificationStatus: z.enum(["PENDING", "APPROVED"]).default("APPROVED")
});

export const createUserAdminSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Ten tai khoan toi thieu 3 ky tu")
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/, "Ten tai khoan chi gom chu, so, ., _, -")
    .transform((v) => v.toLowerCase()),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(9).max(15),
  email: z
    .union([z.string().trim().email().max(150), z.literal(""), z.null()])
    .transform((v) => (v === "" ? null : v))
    .optional(),
  password: z.string().min(6).max(100),
  roleName: z.enum(["CUSTOMER", "ADMIN"]).default("CUSTOMER")
});

export const createFuelPriceSchema = z.object({
  fuelType: z.enum(["GASOLINE", "DIESEL", "ELECTRIC", "HYBRID"]),
  label: z.string().trim().min(2).max(100),
  unit: z.string().trim().min(1).max(30).default("Lít"),
  marketUnitPrice: z.coerce.number().min(0),
  shortageFeePerPctCar: z.coerce.number().min(0).default(15000),
  shortageFeePerPctMotorbike: z.coerce.number().min(0).default(3000),
  note: z.string().trim().max(255).nullable().optional(),
  isActive: z.boolean().default(true)
});

export const updateFuelPriceSchema = createFuelPriceSchema.omit({ fuelType: true }).partial();

export const supplyListQuerySchema = z.object({
  search: z.string().trim().optional(),
  category: z
    .enum(["FUEL", "ELECTRIC_CHARGING", "LUBRICANT", "SPARE_PARTS", "CLEANING_SUPPLY", "OTHER"])
    .optional(),
  fuelType: z.enum(["GASOLINE", "DIESEL", "ELECTRIC", "HYBRID"]).optional(),
  vehicleId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const createSupplyEntrySchema = z.object({
  vehicleId: z.string().uuid().nullable().optional(),
  category: z
    .enum(["FUEL", "ELECTRIC_CHARGING", "LUBRICANT", "SPARE_PARTS", "CLEANING_SUPPLY", "OTHER"])
    .default("FUEL"),
  fuelType: z.enum(["GASOLINE", "DIESEL", "ELECTRIC", "HYBRID"]).nullable().optional(),
  itemName: z.string().trim().min(2).max(150),
  unit: z.string().trim().min(1).max(30).default("Lít"),
  quantity: z.coerce.number().positive(),
  unitPrice: z.coerce.number().min(0),
  supplier: z.string().trim().max(150).nullable().optional(),
  importedAt: z.coerce.date().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  syncToOperatingExpense: z.boolean().default(true)
});

export const updateSupplyEntrySchema = createSupplyEntrySchema.partial();
