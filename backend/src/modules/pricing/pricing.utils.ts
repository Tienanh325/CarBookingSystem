export type SurchargeRuleInput = {
  id: string;
  name: string;
  type: "WEEKEND" | "HOLIDAY" | "OUT_OF_HOURS" | "PEAK_HOUR" | "LATE_NIGHT" | "WEATHER" | "CUSTOM";
  multiplier: number;
  fixedAmount: number;
  startMinute: number | null;
  endMinute: number | null;
  daysOfWeek: string | null;
  weatherConditions: string | null;
};

function localTimeParts(at: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(at);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "0";
  const weekdays: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    minuteOfDay: Number(value("hour")) * 60 + Number(value("minute")),
    dayOfWeek: weekdays[value("weekday")] ?? 0
  };
}

function isTimeMatch(rule: SurchargeRuleInput, minuteOfDay: number) {
  if (rule.startMinute === null || rule.endMinute === null) return true;
  if (rule.startMinute === rule.endMinute) return true;
  if (rule.startMinute < rule.endMinute)
    return minuteOfDay >= rule.startMinute && minuteOfDay < rule.endMinute;
  return minuteOfDay >= rule.startMinute || minuteOfDay < rule.endMinute;
}

function daysCoveredInRange(startAt: Date, endAt: Date) {
  const days = new Set<number>();
  const startDay = new Date(startAt);
  const maxSteps = 31;
  for (let i = 0; i <= maxSteps; i++) {
    const sample = new Date(startDay.getTime() + i * 24 * 60 * 60_000);
    if (sample > endAt) break;
    days.add(localTimeParts(sample).dayOfWeek);
  }
  days.add(localTimeParts(endAt).dayOfWeek);
  return days;
}

export function calculateSurcharges(
  baseAmount: number,
  rules: SurchargeRuleInput[],
  context: { at: Date; endAt?: Date; weatherCondition: string }
) {
  const startParts = localTimeParts(context.at);
  const endParts = context.endAt ? localTimeParts(context.endAt) : startParts;
  const coveredDays = context.endAt
    ? daysCoveredInRange(context.at, context.endAt)
    : new Set([startParts.dayOfWeek]);

  const applied = rules
    .filter((rule) => {
      const days = rule.daysOfWeek?.split(",").filter(Boolean).map(Number);
      if (days?.length && !days.some((d) => coveredDays.has(d))) return false;
      if (rule.startMinute !== null && rule.endMinute !== null) {
        if (!isTimeMatch(rule, startParts.minuteOfDay) && !isTimeMatch(rule, endParts.minuteOfDay)) {
          return false;
        }
      }
      if (rule.type === "WEATHER") {
        const conditions =
          rule.weatherConditions
            ?.split(",")
            .map((item) => item.trim())
            .filter(Boolean) ?? [];
        if (!conditions.includes(context.weatherCondition)) return false;
      }
      return true;
    })
    .map((rule) => ({
      ruleId: rule.id,
      name: rule.name,
      type: rule.type,
      multiplier: rule.multiplier,
      fixedAmount: rule.fixedAmount,
      amount: Math.max(0, Math.round(baseAmount * (rule.multiplier - 1) + rule.fixedAmount))
    }))
    .filter((item) => item.amount > 0);

  return {
    amount: applied.reduce((sum, item) => sum + item.amount, 0),
    applied
  };
}

export type DurationRateBreakdown = {
  totalMinutes: number;
  totalHours: number;
  fullDays: number;
  remainingHours: number;
  billableDays: number;
  amount: number;
};

export function calculateDurationCharge(
  hourlyRate: number,
  dailyRate: number,
  pickupAt: Date,
  returnAt: Date,
  minHours = 2
): DurationRateBreakdown {
  const totalMinutes = Math.max(1, Math.ceil((returnAt.getTime() - pickupAt.getTime()) / 60_000));
  const totalHours = Math.max(minHours, Math.ceil(totalMinutes / 60));
  const fullDays = Math.floor(totalHours / 24);
  const remainingHours = totalHours % 24;
  const billableDays = Math.max(1, Math.ceil(totalHours / 24));

  let amount: number;
  if (fullDays === 0) {
    amount = totalHours >= 8 ? dailyRate : Math.min(dailyRate, totalHours * hourlyRate);
  } else {
    const remCost = remainingHours >= 8 ? dailyRate : Math.min(dailyRate, remainingHours * hourlyRate);
    amount = fullDays * dailyRate + remCost;
  }

  return {
    totalMinutes,
    totalHours,
    fullDays,
    remainingHours,
    billableDays,
    amount: Math.round(amount)
  };
}

export type RentalTaxBreakdownInput = {
  baseRentalFee: number;
  surchargeAmount: number;
  driverFee: number;
  deliveryFee: number;
  platformServiceFee: number;
  tripInsuranceFee: number;
  discountAmount: number;
  platformShareRate: number;
  vatRate: number;
  taxInclusive: boolean;
  bookingDepositRate: number;
  securityDepositAmount: number;
  rentalMode: "SELF_DRIVE" | "WITH_DRIVER" | "DRIVER_ONLY";
};

export function calculateRentalQuoteTotals(input: RentalTaxBreakdownInput) {
  const grossSubtotal =
    input.baseRentalFee +
    input.surchargeAmount +
    input.driverFee +
    input.deliveryFee +
    input.platformServiceFee +
    input.tripInsuranceFee;
  const discount = Math.min(grossSubtotal, Math.max(0, Math.round(input.discountAmount)));
  const promoPlatformCost = Math.round(discount * input.platformShareRate);
  const promoPartnerCost = discount - promoPlatformCost;
  const netAfterDiscount = Math.max(0, grossSubtotal - discount);

  let subtotalBeforeTax: number;
  let vatAmount: number;
  let estimatedRentalTotal: number;

  if (input.taxInclusive) {
    estimatedRentalTotal = Math.round(netAfterDiscount);
    subtotalBeforeTax = Math.round(estimatedRentalTotal / (1 + input.vatRate));
    vatAmount = estimatedRentalTotal - subtotalBeforeTax;
  } else {
    subtotalBeforeTax = Math.round(netAfterDiscount);
    vatAmount = Math.round(subtotalBeforeTax * input.vatRate);
    estimatedRentalTotal = subtotalBeforeTax + vatAmount;
  }

  const bookingDepositAmount = Math.round(estimatedRentalTotal * input.bookingDepositRate);
  const securityDepositAmount =
    input.rentalMode === "SELF_DRIVE" ? Math.round(input.securityDepositAmount) : 0;

  return {
    grossSubtotal: Math.round(grossSubtotal),
    discountAmount: discount,
    promoPlatformCost,
    promoPartnerCost,
    subtotalBeforeTax,
    vatRate: input.vatRate,
    vatAmount,
    estimatedRentalTotal,
    bookingDepositAmount,
    securityDepositAmount
  };
}

export type SettlementExtraCharge = {
  amount: number;
  taxable: boolean;
  vatAmount: number;
  beneficiary: "PLATFORM" | "OWNER" | "DRIVER" | "THIRD_PARTY";
};

export type SettlementCalculationInput = {
  ownershipType?: "PLATFORM" | "PARTNER" | null;
  rentalMode: "SELF_DRIVE" | "WITH_DRIVER" | "DRIVER_ONLY";
  ownerTaxProfileType?: "INDIVIDUAL" | "BUSINESS" | null;
  driverEmploymentType?: "COMPANY_STAFF" | "FREELANCE_PARTNER" | null;
  baseRentalFee: number;
  surchargeAmount: number;
  driverFee: number;
  deliveryFee: number;
  platformServiceFee: number;
  tripInsuranceFee: number;
  promoPlatformCost: number;
  promoPartnerCost: number;
  estimatedRentalTotal: number;
  depositHeldAmount: number;
  commissionRate: number;
  driverCommissionRate: number;
  vatRate: number;
  partnerWithholdingRate: number;
  driverWithholdingRate: number;
  extraCharges: SettlementExtraCharge[];
};

/**
 * Computes transparent accounting breakdown separating GMV, Security Deposit,
 * Platform Revenue (ex-VAT), Output VAT, Withholding Taxes, Partner Net, and Driver Net.
 */
export function calculateRentalSettlement(input: SettlementCalculationInput) {
  const extraTaxableTotal = input.extraCharges
    .filter((item) => item.taxable)
    .reduce((sum, item) => sum + item.amount, 0);
  const extraVatAmount = input.extraCharges
    .filter((item) => item.taxable)
    .reduce((sum, item) => sum + item.vatAmount, 0);
  const extraPassthroughTotal = input.extraCharges
    .filter((item) => !item.taxable)
    .reduce((sum, item) => sum + item.amount, 0);
  const extraChargesTotal = extraTaxableTotal + extraPassthroughTotal;
  const finalTotal = Math.round(input.estimatedRentalTotal + extraChargesTotal);

  const rentalBaseValue = Math.max(0, input.baseRentalFee + input.surchargeAmount - input.promoPartnerCost);

  const ownerExtraTaxable = input.extraCharges
    .filter((item) => item.taxable && item.beneficiary === "OWNER")
    .reduce((sum, item) => sum + item.amount, 0);
  const ownerExtraPassthrough = input.extraCharges
    .filter((item) => !item.taxable && item.beneficiary === "OWNER")
    .reduce((sum, item) => sum + item.amount, 0);
  const platformExtraTaxable = input.extraCharges
    .filter((item) => item.taxable && item.beneficiary === "PLATFORM")
    .reduce((sum, item) => sum + item.amount, 0);
  const driverExtraTaxable = input.extraCharges
    .filter((item) => item.taxable && item.beneficiary === "DRIVER")
    .reduce((sum, item) => sum + item.amount, 0);

  let platformCommissionAmount = 0;
  let ownerTaxWithheld = 0;
  let partnerNetAmount = 0;

  let platformGrossRevenue = input.platformServiceFee + input.tripInsuranceFee + platformExtraTaxable;

  if (input.ownershipType === "PLATFORM") {
    platformGrossRevenue += rentalBaseValue + input.deliveryFee + ownerExtraTaxable;
  } else if (input.ownershipType === "PARTNER") {
    const commissionableOwnerBase = rentalBaseValue + ownerExtraTaxable;
    platformCommissionAmount = Math.round(commissionableOwnerBase * input.commissionRate);
    platformGrossRevenue += platformCommissionAmount;
    const partnerGrossBeforeTax =
      Math.max(0, commissionableOwnerBase - platformCommissionAmount) + input.deliveryFee;

    const taxRate = input.ownerTaxProfileType === "BUSINESS" ? 0 : input.partnerWithholdingRate;
    ownerTaxWithheld = Math.round(partnerGrossBeforeTax * taxRate);
    partnerNetAmount = Math.max(0, partnerGrossBeforeTax - ownerTaxWithheld) + ownerExtraPassthrough;
  }

  let driverCommissionAmount = 0;
  let driverTaxWithheld = 0;
  let driverNetAmount = 0;
  if (
    (input.rentalMode === "WITH_DRIVER" || input.rentalMode === "DRIVER_ONLY") &&
    input.driverFee + driverExtraTaxable > 0
  ) {
    const driverGross = input.driverFee + driverExtraTaxable;
    driverCommissionAmount = Math.round(driverGross * input.driverCommissionRate);
    platformGrossRevenue += driverCommissionAmount;
    const driverAfterCommission = Math.max(0, driverGross - driverCommissionAmount);
    const driverTaxRate = input.driverEmploymentType === "COMPANY_STAFF" ? 0 : input.driverWithholdingRate;
    driverTaxWithheld = Math.round(driverAfterCommission * driverTaxRate);
    driverNetAmount = Math.max(0, driverAfterCommission - driverTaxWithheld);
  }

  platformGrossRevenue = Math.max(0, Math.round(platformGrossRevenue));
  const platformOutputVat = Math.round(platformGrossRevenue - platformGrossRevenue / (1 + input.vatRate));
  const platformNetRevenue = Math.max(0, platformGrossRevenue - platformOutputVat);
  const withholdingTaxAmount = ownerTaxWithheld + driverTaxWithheld;

  const depositDeductedAmount = Math.min(input.depositHeldAmount, extraChargesTotal);
  const depositRefundedAmount = Math.max(0, input.depositHeldAmount - depositDeductedAmount);

  return {
    extraChargesTotal: Math.round(extraChargesTotal),
    extraTaxableTotal: Math.round(extraTaxableTotal),
    extraVatAmount: Math.round(extraVatAmount),
    extraPassthroughTotal: Math.round(extraPassthroughTotal),
    finalTotal,
    depositDeductedAmount: Math.round(depositDeductedAmount),
    depositRefundedAmount: Math.round(depositRefundedAmount),
    platformCommissionAmount: Math.round(platformCommissionAmount + driverCommissionAmount),
    platformGrossRevenue,
    platformOutputVat,
    platformNetRevenue,
    ownerTaxWithheld,
    driverTaxWithheld,
    withholdingTaxAmount,
    partnerNetAmount: Math.round(partnerNetAmount),
    driverNetAmount: Math.round(driverNetAmount)
  };
}
