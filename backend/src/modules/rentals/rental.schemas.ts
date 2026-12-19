import { inspectionPhotoSchema } from "../../integrations/evidence";
import { deliveryPoint } from "../../utils/geo";
import { z } from "zod";
import { paginationSchema } from "../../utils/pagination";

const pointSchema = z.object({
  address: z.string().trim().min(3).max(191),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional()
});

const customerVehicleInfoSchema = z.object({
  transmission: z.enum(["AUTO", "MANUAL"]).default("AUTO"),
  modelName: z.string().trim().min(2).max(120),
  segment: z.string().trim().max(80).optional(),
  licensePlate: z.string().trim().min(4).max(30),
  color: z.string().trim().max(40).optional()
});

const driverPreferencesSchema = z.object({
  vipAttire: z.boolean().default(false),
  nonSmoking: z.boolean().default(true),
  englishSpeaking: z.boolean().default(false),
  ndaRequired: z.boolean().default(false),
  notes: z.string().trim().max(500).optional()
});

const baseEstimateRentalSchema = z.object({
  vehicleId: z.string().uuid().optional(),
  pickupAt: z.coerce.date(),
  returnAt: z.coerce.date(),
  rentalMode: z.enum(["SELF_DRIVE", "WITH_DRIVER", "DRIVER_ONLY"]).default("SELF_DRIVE"),
  pickupMethod: z.enum(["SELF_PICKUP", "DELIVERY"]).default("SELF_PICKUP"),
  deliveryOriginPoint: pointSchema.optional(),
  deliveryOriginAddress: z.string().trim().min(3).max(191).optional(),
  deliveryPoint: pointSchema.optional(),
  deliveryAddress: z.string().trim().min(3).max(191).optional(),
  preferredDriverId: z.string().uuid().optional(),
  privateDriverPackage: z.enum(["HOURLY", "DAILY", "INTERCITY"]).optional(),
  customerVehicleInfo: customerVehicleInfoSchema.optional(),
  driverPreferences: driverPreferencesSchema.optional(),
  promotionCode: z.string().trim().min(1).max(40).optional(),
  includeTripInsurance: z.boolean().default(false)
});

export const estimateRentalSchema = baseEstimateRentalSchema.superRefine((data, ctx) => {
  if (data.rentalMode === "DRIVER_ONLY" || data.pickupMethod === "DELIVERY") {
    const point =
      data.deliveryPoint ?? (data.deliveryAddress ? { address: data.deliveryAddress } : undefined);
    if (!point)
      ctx.addIssue({ code: "custom", path: ["deliveryPoint"], message: "Vui lòng chọn điểm nhận xe." });
    else {
      try {
        deliveryPoint(point);
      } catch (error) {
        ctx.addIssue({ code: "custom", path: ["deliveryPoint"], message: (error as Error).message });
      }
    }
  }
  if (data.rentalMode !== "DRIVER_ONLY" && !data.vehicleId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["vehicleId"],
      message: "Vui lòng chọn xe để thuê"
    });
  }
});

export const createRentalSchema = baseEstimateRentalSchema
  .extend({
    returnPoint: pointSchema.optional(),
    returnAddress: z.string().trim().min(3).max(191).optional(),
    paymentMethod: z.enum(["CASH", "WALLET", "VIETQR"]).default("WALLET")
  })
  .superRefine((data, ctx) => {
    const hasDeliveryAddress = Boolean(data.deliveryPoint?.address || data.deliveryAddress);
    if (data.rentalMode !== "DRIVER_ONLY" && !data.vehicleId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["vehicleId"],
        message: "Vui long chon xe de thue"
      });
    }
    if (data.rentalMode !== "DRIVER_ONLY" && data.pickupMethod === "DELIVERY" && !hasDeliveryAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deliveryPoint"],
        message: "Vui long nhap dia chi giao xe tan noi"
      });
    }
    if (data.rentalMode === "DRIVER_ONLY" && !data.customerVehicleInfo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["customerVehicleInfo"],
        message: "Vui long nhap thong tin xe cua ban de tai xe rieng phuc vu"
      });
    }
    if (data.rentalMode === "DRIVER_ONLY" && !hasDeliveryAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deliveryPoint"],
        message: "Vui long nhap diem don khach / dia chi xe dau"
      });
    }
  });

export const rentalIdParamSchema = z.object({
  id: z.string().uuid()
});

export const listRentalsQuerySchema = z.object({
  as: z.enum(["customer", "owner", "driver"]).optional()
});
export const rentalHistoryQuerySchema = paginationSchema.extend({
  as: z.enum(["customer", "owner", "driver"]).optional()
});

export const confirmCheckInSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, "Nhập mã bàn giao gồm 4 chữ số.")
});

export const checkInPayloadSchema = z.object({
  odometerKm: z.number().int().min(0).max(2_000_000),
  fuelLevelPct: z.number().int().min(0).max(100),
  conditionNotes: z.string().trim().max(2000).optional(),
  pin: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
  photos: z.array(inspectionPhotoSchema).min(1, "Cần ít nhất một ảnh hiện trạng xe.").max(12)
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
  legSequence: z.number().int().positive().optional(),
  odometerKm: z.number().int().min(0).max(2_000_000),
  fuelLevelPct: z.number().int().min(0).max(100),
  actualReturnAt: z.coerce.date().optional(),
  conditionNotes: z.string().trim().max(2000).optional(),
  photos: z.array(inspectionPhotoSchema).min(1, "Cần ít nhất một ảnh hiện trạng xe.").max(12),
  extraCharges: z.array(extraChargeInputSchema).max(20).default([])
});

export const requestExtensionSchema = z.object({
  newReturnAt: z.coerce.date(),
  note: z.string().trim().max(500).optional()
});

export const disputeRentalSchema = z.object({
  reason: z.string().trim().min(5).max(500),
  chargeIds: z.array(z.string().uuid()).min(1).optional()
});

export const cancelRentalSchema = z.object({
  expectedFee: z.number().int().nonnegative().optional(),
  reason: z.string().trim().min(3).max(191)
});

const ratingScore = z.number().int().min(1).max(5).optional();
const ratingNote = z.string().trim().max(500).optional();
export const rateRentalSchema = z
  .object({
    vehicleScore: ratingScore,
    ownerScore: ratingScore,
    driverScore: ratingScore,
    comment: ratingNote,
    ownerComment: ratingNote,
    driverComment: ratingNote
  })
  .strict()
  .refine((data) => data.vehicleScore || data.ownerScore || data.driverScore, "Vui lòng chọn số sao.");
export type RatingInput = z.infer<typeof rateRentalSchema>;
