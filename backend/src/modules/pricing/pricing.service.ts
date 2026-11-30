import { Prisma } from "@prisma/client";
import { env } from "../../config/env";
import { getRoadRoute } from "../../integrations/routing.service";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { validatePromotionForFare } from "../promotions/promotion.service";
import { calculateDurationCharge, calculateRentalQuoteTotals, calculateSurcharges } from "./pricing.utils";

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

export async function estimateRentalQuote(
  input: {
    vehicleId: string;
    pickupAt: Date;
    returnAt: Date;
    rentalMode: "SELF_DRIVE" | "WITH_DRIVER";
    pickupMethod: "SELF_PICKUP" | "DELIVERY";
    deliveryPoint?: { address: string; lat: number; lng: number };
    promotionCode?: string;
    includeTripInsurance?: boolean;
  },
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

  const vehicle = await db.vehicle.findUnique({
    where: { id: input.vehicleId },
    include: { vehicleType: true, owner: true }
  });
  if (!vehicle || !vehicle.isActive || vehicle.registrationStatus !== "APPROVED") {
    throw new ApiError(404, "VEHICLE_NOT_FOUND", "Xe khong ton tai hoac chua san sang cho thue");
  }
  if (vehicle.supportedModes !== "BOTH" && vehicle.supportedModes !== input.rentalMode) {
    throw new ApiError(422, "RENTAL_MODE_UNSUPPORTED", "Xe khong ho tro hinh thuc thue da chon");
  }
  if (input.pickupMethod === "DELIVERY" && !vehicle.supportsDelivery) {
    throw new ApiError(422, "DELIVERY_UNSUPPORTED", "Xe nay chi ho tro nhan tai diem co dinh");
  }

  const baseBreakdown = calculateDurationCharge(
    Number(vehicle.hourlyRate),
    Number(vehicle.dailyRate),
    input.pickupAt,
    input.returnAt
  );
  const driverBreakdown =
    input.rentalMode === "WITH_DRIVER"
      ? calculateDurationCharge(
          Number(vehicle.driverHourlyRate),
          Number(vehicle.driverDailyRate),
          input.pickupAt,
          input.returnAt
        )
      : { ...baseBreakdown, amount: 0 };

  let deliveryDistanceKm = 0;
  let deliveryFee = 0;
  if (input.pickupMethod === "DELIVERY" && input.deliveryPoint) {
    const route = await getRoadRoute(
      [
        { lat: Number(vehicle.pickupLat), lng: Number(vehicle.pickupLng) },
        { lat: input.deliveryPoint.lat, lng: input.deliveryPoint.lng }
      ],
      input.pickupAt
    );
    deliveryDistanceKm = Number(route.distanceKm.toFixed(2));
    deliveryFee = Math.round(deliveryDistanceKm * Number(vehicle.deliveryFeePerKm));
  }

  const [surchargeRules, pricingContext, taxConfig] = await Promise.all([
    db.surchargeRule.findMany({
      where: {
        isActive: true,
        OR: [{ vehicleTypeId: null }, { vehicleTypeId: vehicle.vehicleTypeId }],
        activeFrom: { lte: input.returnAt },
        AND: [{ OR: [{ activeTo: null }, { activeTo: { gte: input.pickupAt } }] }]
      }
    }),
    db.pricingContext.findUnique({ where: { id: "GLOBAL" } }),
    loadActiveTaxConfig(input.pickupAt, db)
  ]);

  const surcharge = calculateSurcharges(
    baseBreakdown.amount,
    surchargeRules.map((item) => ({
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
      hourlyRate: Number(vehicle.hourlyRate),
      dailyRate: Number(vehicle.dailyRate),
      driverHourlyRate: Number(vehicle.driverHourlyRate),
      driverDailyRate: Number(vehicle.driverDailyRate),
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
