import { requireCurrentDossier } from "../vehicles/vehicle-dossier";
import { Prisma } from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { calculateTwoPointDeliveryDistanceKm } from "../../utils/geo";
import { validatePromotionForFare } from "../promotions/promotion.service";
import { calculateDurationCharge, calculateRentalQuoteTotals, calculateSurcharges } from "./pricing.utils";
import { snapshotSurchargeRules } from "./extension-pricing";

export async function loadActiveTaxConfig(
  at = new Date(),
  db: Prisma.TransactionClient = prisma as unknown as Prisma.TransactionClient
) {
  const rules = await db.taxRule.findMany({
    where: {
      isActive: true,
      effectiveFrom: { lte: at },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: at } }]
    },
    orderBy: { effectiveFrom: "desc" }
  });

  const outputVatRule = rules.find((r) => r.taxType === "OUTPUT_VAT");
  const partnerVatRule = rules.find((r) => r.taxType === "PARTNER_VAT_WITHHOLD");
  const partnerPitRule = rules.find((r) => r.taxType === "PARTNER_PIT_WITHHOLD");
  const driverWithholdRule = rules.find((r) => r.taxType === "DRIVER_WITHHOLDING");

  return {
    vatRate: outputVatRule ? Number(outputVatRule.rate) : 0.1,
    taxInclusive: outputVatRule ? outputVatRule.taxInclusive : true,
    outputVatCode: outputVatRule?.code ?? "VAT_OUTPUT_STD",
    partnerVatWithholdRate: partnerVatRule ? Number(partnerVatRule.rate) : 0.05,
    partnerVatRuleCode: partnerVatRule?.code ?? "PARTNER_VAT_INDIVIDUAL",
    partnerPitWithholdRate: partnerPitRule ? Number(partnerPitRule.rate) : 0.05,
    partnerPitRuleCode: partnerPitRule?.code ?? "PARTNER_PIT_INDIVIDUAL",
    driverWithholdingRate: driverWithholdRule ? Number(driverWithholdRule.rate) : 0.045,
    driverWithholdRuleCode: driverWithholdRule?.code ?? "DRIVER_WITHHOLD_FREELANCE"
  };
}

export type EstimateQuoteInput = {
  vehicleId?: string;
  pickupAt: Date;
  returnAt: Date;
  rentalMode: "SELF_DRIVE" | "WITH_DRIVER" | "DRIVER_ONLY";
  pickupMethod: "SELF_PICKUP" | "DELIVERY";
  deliveryOriginPoint?: { address: string; lat?: number; lng?: number };
  deliveryOriginAddress?: string;
  deliveryPoint?: { address: string; lat?: number; lng?: number };
  deliveryAddress?: string;
  preferredDriverId?: string;
  privateDriverPackage?: "HOURLY" | "DAILY" | "INTERCITY";
  promotionCode?: string;
  includeTripInsurance?: boolean;
};

async function estimatePrivateDriverQuote(
  input: EstimateQuoteInput,
  userId?: string,
  db: Prisma.TransactionClient = prisma as unknown as Prisma.TransactionClient
) {
  const pkg = input.privateDriverPackage ?? "HOURLY";
  const driver = input.preferredDriverId
    ? await db.driverProfile.findUnique({
        where: { id: input.preferredDriverId },
        include: { user: { select: { id: true, fullName: true, phone: true, avatarUrl: true } } }
      })
    : null;
  if (input.preferredDriverId && (!driver || driver.verificationStatus !== "APPROVED")) {
    throw new ApiError(404, "DRIVER_NOT_FOUND", "Tai xe khong ton tai hoac chua duoc duyet");
  }

  const hourlyRate = driver ? Number(driver.privateHourlyRate) : 150_000;
  const dailyRate = driver ? Number(driver.privateDailyRate) : 1_200_000;
  const intercityRate = driver ? Number(driver.privateIntercityRate) : 1_500_000;

  const durationMin = (input.returnAt.getTime() - input.pickupAt.getTime()) / 60_000;
  if (pkg === "HOURLY" && durationMin < 180) {
    throw new ApiError(422, "DRIVER_MIN_DURATION", "Goi thue tai xe rieng theo gio toi thieu la 3 gio");
  }

  const driverBreakdown =
    pkg === "INTERCITY"
      ? calculateDurationCharge(
          Math.round(intercityRate / 8),
          intercityRate,
          input.pickupAt,
          input.returnAt,
          8
        )
      : pkg === "DAILY"
        ? calculateDurationCharge(hourlyRate, dailyRate, input.pickupAt, input.returnAt, 8)
        : calculateDurationCharge(hourlyRate, dailyRate, input.pickupAt, input.returnAt, 3);

  const [surchargeRules, pricingContext, taxConfig] = await Promise.all([
    db.surchargeRule.findMany({
      where: {
        isActive: true,
        vehicleTypeId: null
      }
    }),
    db.pricingContext.findUnique({ where: { id: "GLOBAL" } }),
    loadActiveTaxConfig(input.pickupAt, db)
  ]);

  const surcharge = calculateSurcharges(
    driverBreakdown.amount,
    surchargeRules
      .filter((r) => r.activeFrom < input.returnAt && (!r.activeTo || r.activeTo > input.pickupAt))
      .map((item) => ({
        ...item,
        multiplier: Number(item.multiplier),
        fixedAmount: Number(item.fixedAmount)
      })),
    {
      at: input.pickupAt,
      endAt: input.returnAt,
      weatherCondition: pricingContext?.weatherCondition ?? "NORMAL"
    }
  );

  const grossBeforeDiscount = driverBreakdown.amount + surcharge.amount;
  let discountAmount = 0;
  let promotionId: string | undefined;
  let platformShareRate = 1;
  if (input.promotionCode) {
    const promo = await validatePromotionForFare(input.promotionCode, grossBeforeDiscount, userId, db);
    discountAmount = promo.discount;
    promotionId = promo.promotion.id;
    platformShareRate = promo.platformShareRate;
  }

  const totals = calculateRentalQuoteTotals({
    baseRentalFee: 0,
    surchargeAmount: surcharge.amount,
    driverFee: driverBreakdown.amount,
    deliveryFee: 0,
    platformServiceFee: 0,
    tripInsuranceFee: 0,
    discountAmount,
    platformShareRate,
    vatRate: taxConfig.vatRate,
    taxInclusive: taxConfig.taxInclusive,
    bookingDepositRate: 0.3,
    securityDepositAmount: 0,
    rentalMode: "DRIVER_ONLY"
  });

  return {
    vehicle: null,
    driver,
    duration: {
      totalHours: driverBreakdown.totalHours,
      fullDays: driverBreakdown.fullDays,
      remainingHours: driverBreakdown.remainingHours,
      billableDays: driverBreakdown.billableDays
    },
    allowedKm: null,
    deliveryDistanceKm: 0,
    baseRentalFee: 0,
    surchargeAmount: surcharge.amount,
    surchargeBreakdown: surcharge.applied,
    driverFee: driverBreakdown.amount,
    deliveryFee: 0,
    platformServiceFee: 0,
    tripInsuranceFee: 0,
    promotionId,
    ...totals,
    weatherCondition: pricingContext?.weatherCondition ?? "NORMAL",
    pricingSnapshot: {
      extensionSurchargeRules: snapshotSurchargeRules(
        surchargeRules.map((r) => ({
          ...r,
          multiplier: Number(r.multiplier),
          fixedAmount: Number(r.fixedAmount)
        }))
      ),
      weatherCondition: pricingContext?.weatherCondition ?? "NORMAL",
      hourlyRate: 0,
      dailyRate: 0,
      driverHourlyRate: pkg === "INTERCITY" ? Math.round(intercityRate / 8) : hourlyRate,
      driverDailyRate: pkg === "INTERCITY" ? intercityRate : dailyRate,
      privateDriverPackage: pkg,
      dailyKmLimit: null,
      overageFeePerKm: 0,
      lateFeePerHour: hourlyRate,
      deliveryFeePerKm: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 0,
      lateGraceMinutes: env.lateReturnGraceMinutes
    },
    taxSnapshot: taxConfig
  };
}

export async function estimateRentalQuote(
  input: EstimateQuoteInput,
  userId?: string,
  db: Prisma.TransactionClient = prisma as unknown as Prisma.TransactionClient
) {
  if (input.returnAt <= input.pickupAt) {
    throw new ApiError(422, "RENTAL_TIME_INVALID", "Thoi gian tra xe phai sau thoi gian nhan xe");
  }
  const durationMin = (input.returnAt.getTime() - input.pickupAt.getTime()) / 60_000;
  if (durationMin < 60) {
    throw new ApiError(422, "RENTAL_MIN_DURATION", "Thoi gian thue toi thieu la 1 gio");
  }

  if (input.rentalMode === "DRIVER_ONLY") {
    return estimatePrivateDriverQuote(input, userId, db);
  }
  if (!input.vehicleId) {
    throw new ApiError(422, "VEHICLE_REQUIRED", "Vui long chon xe de thue");
  }

  const vehicle = await db.vehicle.findUnique({
    where: { id: input.vehicleId },
    include: { vehicleType: true, owner: true }
  });
  if (!vehicle || !vehicle.isActive || vehicle.registrationStatus !== "APPROVED") {
    throw new ApiError(404, "VEHICLE_NOT_FOUND", "Xe khong ton tai hoac chua san sang cho thue");
  }
  if (vehicle.ownershipType === "PARTNER") await requireCurrentDossier(db, vehicle.id, input.returnAt);
  if (input.pickupMethod === "DELIVERY" && !vehicle.supportsDelivery) {
    throw new ApiError(422, "DELIVERY_UNSUPPORTED", "Xe nay chi ho tro nhan tai diem co dinh");
  }

  const baseBreakdown = calculateDurationCharge(
    Number(vehicle.hourlyRate),
    Number(vehicle.dailyRate),
    input.pickupAt,
    input.returnAt
  );
  const isMotorbike = vehicle.vehicleType?.category === "MOTORBIKE";
  const effectiveDriverHourlyRate =
    Number(vehicle.driverHourlyRate) > 0 ? Number(vehicle.driverHourlyRate) : isMotorbike ? 45000 : 65000;
  const effectiveDriverDailyRate =
    Number(vehicle.driverDailyRate) > 0 ? Number(vehicle.driverDailyRate) : isMotorbike ? 300000 : 450000;
  const driverBreakdown =
    input.rentalMode === "WITH_DRIVER"
      ? calculateDurationCharge(
          effectiveDriverHourlyRate,
          effectiveDriverDailyRate,
          input.pickupAt,
          input.returnAt
        )
      : { ...baseBreakdown, amount: 0 };

  const originPoint = {
    address: vehicle.pickupAddress,
    lat: Number(vehicle.pickupLat),
    lng: Number(vehicle.pickupLng)
  };
  const destinationPoint =
    input.deliveryPoint ?? (input.deliveryAddress ? { address: input.deliveryAddress } : undefined);

  let deliveryDistanceKm = 0;
  let deliveryFee = 0;
  if (input.pickupMethod === "DELIVERY" && destinationPoint?.address) {
    deliveryDistanceKm = calculateTwoPointDeliveryDistanceKm(originPoint, destinationPoint);
    deliveryFee = Math.round(deliveryDistanceKm * Number(vehicle.deliveryFeePerKm));
  }

  const [surchargeRules, pricingContext, taxConfig] = await Promise.all([
    db.surchargeRule.findMany({
      where: {
        isActive: true,
        OR: [{ vehicleTypeId: null }, { vehicleTypeId: vehicle.vehicleTypeId }]
      }
    }),
    db.pricingContext.findUnique({ where: { id: "GLOBAL" } }),
    loadActiveTaxConfig(input.pickupAt, db)
  ]);

  const surcharge = calculateSurcharges(
    baseBreakdown.amount,
    surchargeRules
      .filter((r) => r.activeFrom < input.returnAt && (!r.activeTo || r.activeTo > input.pickupAt))
      .map((item) => ({
        ...item,
        multiplier: Number(item.multiplier),
        fixedAmount: Number(item.fixedAmount)
      })),
    {
      at: input.pickupAt,
      endAt: input.returnAt,
      weatherCondition: pricingContext?.weatherCondition ?? "NORMAL"
    }
  );

  const platformServiceFee =
    vehicle.ownershipType === "PARTNER" ? Math.round(baseBreakdown.amount * env.platformServiceFeeRate) : 0;
  const tripInsuranceFee =
    input.includeTripInsurance && input.rentalMode === "SELF_DRIVE" ? baseBreakdown.billableDays * 60_000 : 0;

  const grossBeforeDiscount =
    baseBreakdown.amount +
    surcharge.amount +
    driverBreakdown.amount +
    deliveryFee +
    platformServiceFee +
    tripInsuranceFee;

  let discountAmount = 0;
  let promotionId: string | undefined;
  let platformShareRate = 1;
  if (input.promotionCode) {
    const promo = await validatePromotionForFare(input.promotionCode, grossBeforeDiscount, userId, db);
    discountAmount = promo.discount;
    promotionId = promo.promotion.id;
    platformShareRate = promo.platformShareRate;
  }

  const totals = calculateRentalQuoteTotals({
    baseRentalFee: baseBreakdown.amount,
    surchargeAmount: surcharge.amount,
    driverFee: driverBreakdown.amount,
    deliveryFee,
    platformServiceFee,
    tripInsuranceFee,
    discountAmount,
    platformShareRate,
    vatRate: taxConfig.vatRate,
    taxInclusive: taxConfig.taxInclusive,
    bookingDepositRate: Number(vehicle.bookingDepositRate),
    securityDepositAmount: Number(vehicle.securityDepositAmount),
    rentalMode: input.rentalMode
  });

  const allowedKm = vehicle.dailyKmLimit ? vehicle.dailyKmLimit * baseBreakdown.billableDays : null;

  return {
    vehicle,
    duration: {
      totalHours: baseBreakdown.totalHours,
      fullDays: baseBreakdown.fullDays,
      remainingHours: baseBreakdown.remainingHours,
      billableDays: baseBreakdown.billableDays
    },
    allowedKm,
    deliveryDistanceKm,
    baseRentalFee: baseBreakdown.amount,
    surchargeAmount: surcharge.amount,
    surchargeBreakdown: surcharge.applied,
    driverFee: driverBreakdown.amount,
    deliveryFee,
    platformServiceFee,
    tripInsuranceFee,
    promotionId,
    ...totals,
    weatherCondition: pricingContext?.weatherCondition ?? "NORMAL",
    pricingSnapshot: {
      deliveryDistanceKm,
      deliveryDistanceMethod: "HAVERSINE_ESTIMATE_1_2",
      deliveryOrigin: originPoint,
      extensionSurchargeRules: snapshotSurchargeRules(
        surchargeRules.map((r) => ({
          ...r,
          multiplier: Number(r.multiplier),
          fixedAmount: Number(r.fixedAmount)
        }))
      ),
      weatherCondition: pricingContext?.weatherCondition ?? "NORMAL",
      hourlyRate: Number(vehicle.hourlyRate),
      dailyRate: Number(vehicle.dailyRate),
      driverHourlyRate: effectiveDriverHourlyRate,
      driverDailyRate: effectiveDriverDailyRate,
      dailyKmLimit: vehicle.dailyKmLimit,
      overageFeePerKm: Number(vehicle.overageFeePerKm),
      lateFeePerHour: Number(vehicle.lateFeePerHour),
      deliveryFeePerKm: Number(vehicle.deliveryFeePerKm),
      bookingDepositRate: Number(vehicle.bookingDepositRate),
      securityDepositAmount: Number(vehicle.securityDepositAmount),
      lateGraceMinutes: env.lateReturnGraceMinutes
    },
    taxSnapshot: taxConfig
  };
}

export async function listSurchargeRules() {
  return prisma.surchargeRule.findMany({ include: { vehicleType: true }, orderBy: { createdAt: "desc" } });
}

export async function createSurchargeRule(input: Prisma.SurchargeRuleUncheckedCreateInput) {
  return prisma.surchargeRule.create({ data: input });
}

export async function updateSurchargeRule(id: string, input: Prisma.SurchargeRuleUncheckedUpdateInput) {
  return prisma.surchargeRule.update({ where: { id }, data: input });
}

export async function getPricingContext() {
  return prisma.pricingContext.upsert({ where: { id: "GLOBAL" }, create: { id: "GLOBAL" }, update: {} });
}

export async function updateWeatherCondition(weatherCondition: "NORMAL" | "RAIN" | "HEAVY_RAIN" | "FLOOD") {
  return prisma.pricingContext.upsert({
    where: { id: "GLOBAL" },
    create: { id: "GLOBAL", weatherCondition },
    update: { weatherCondition }
  });
}

export async function listTaxRules() {
  return prisma.taxRule.findMany({ orderBy: { createdAt: "desc" } });
}

export async function createTaxRule(input: Prisma.TaxRuleUncheckedCreateInput) {
  return prisma.taxRule.create({ data: input });
}

export async function updateTaxRule(id: string, input: Prisma.TaxRuleUncheckedUpdateInput) {
  return prisma.taxRule.update({ where: { id }, data: input });
}
