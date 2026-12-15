import { z } from "zod";
import { ApiError } from "../../utils/api-error";
import { calculateDurationCharge, calculateSurcharges, type SurchargeRuleInput } from "./pricing.utils";

const rate = z.number().finite().nonnegative();
const ruleSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(["WEEKEND", "HOLIDAY", "OUT_OF_HOURS", "PEAK_HOUR", "LATE_NIGHT", "WEATHER", "CUSTOM"]),
  multiplier: rate,
  fixedAmount: rate,
  startMinute: z.number().nullable(),
  endMinute: z.number().nullable(),
  daysOfWeek: z.string().nullable(),
  weatherConditions: z.string().nullable(),
  activeFrom: z.string().datetime(),
  activeTo: z.string().datetime().nullable()
});
const pricingSchema = z.object({
  hourlyRate: rate,
  dailyRate: rate,
  driverHourlyRate: rate,
  driverDailyRate: rate,
  extensionSurchargeRules: z.array(ruleSchema).optional(),
  weatherCondition: z.string().optional()
});
const taxSchema = z.object({ vatRate: rate, taxInclusive: z.boolean() });

export function snapshotSurchargeRules(
  rules: (SurchargeRuleInput & { activeFrom: Date; activeTo: Date | null })[]
) {
  return rules.map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    multiplier: Number(r.multiplier),
    fixedAmount: Number(r.fixedAmount),
    startMinute: r.startMinute,
    endMinute: r.endMinute,
    daysOfWeek: r.daysOfWeek,
    weatherConditions: r.weatherConditions,
    activeFrom: r.activeFrom.toISOString(),
    activeTo: r.activeTo?.toISOString() ?? null
  }));
}

// Each extension is an additional period, billed in whole hours (minimum one).
// No new promotion, delivery, insurance or platform booking fee is charged here.
export function calculateExtensionPrice(input: {
  pricingSnapshot: unknown;
  taxSnapshot: unknown;
  rentalMode: string;
  previousReturnAt: Date;
  newReturnAt: Date;
}) {
  const pricing = pricingSchema.safeParse(input.pricingSnapshot);
  const tax = taxSchema.safeParse(input.taxSnapshot);
  if (!pricing.success || !tax.success) {
    throw new ApiError(
      409,
      "EXTENSION_PRICING_UNAVAILABLE",
      "Don cu thieu bang gia da chot. Vui long lien he ho tro de gia han"
    );
  }
  const p = pricing.data;
  const hasDriver = input.rentalMode !== "SELF_DRIVE";
  if (hasDriver && (p.driverHourlyRate <= 0 || p.driverDailyRate <= 0)) {
    throw new ApiError(
      409,
      "EXTENSION_PRICING_UNAVAILABLE",
      "Don cu thieu don gia tai xe da chot. Vui long lien he ho tro"
    );
  }
  const charge = (hourly: number, daily: number) =>
    calculateDurationCharge(hourly, daily, input.previousReturnAt, input.newReturnAt, 1).amount;
  const additionalBaseFee = input.rentalMode === "DRIVER_ONLY" ? 0 : charge(p.hourlyRate, p.dailyRate);
  const driverFee = hasDriver ? charge(p.driverHourlyRate, p.driverDailyRate) : 0;
  const rules = (p.extensionSurchargeRules ?? []).filter(
    (r) =>
      new Date(r.activeFrom) < input.newReturnAt &&
      (!r.activeTo || new Date(r.activeTo) > input.previousReturnAt)
  );
  const surcharge = calculateSurcharges(
    input.rentalMode === "DRIVER_ONLY" ? driverFee : additionalBaseFee,
    rules,
    {
      at: input.previousReturnAt,
      endAt: input.newReturnAt,
      weatherCondition: p.weatherCondition ?? "NORMAL"
    }
  );
  const subtotal = additionalBaseFee + driverFee + surcharge.amount;
  const subtotalBeforeTax = tax.data.taxInclusive ? Math.round(subtotal / (1 + tax.data.vatRate)) : subtotal;
  const vatAmount = tax.data.taxInclusive
    ? subtotal - subtotalBeforeTax
    : Math.round(subtotal * tax.data.vatRate);
  return {
    additionalBaseFee,
    driverFee,
    surchargeAmount: surcharge.amount,
    vatAmount,
    totalAmount: subtotalBeforeTax + vatAmount,
    pricingSnapshot: {
      policy: "BOOKING_RATES_ADDITIONAL_PERIOD_V1",
      minimumHours: 1,
      ...p,
      ...tax.data,
      surchargeSource: p.extensionSurchargeRules ? "BOOKING_SNAPSHOT" : "LEGACY_NO_ADDITIONAL_SURCHARGE",
      previousReturnAt: input.previousReturnAt.toISOString(),
      newReturnAt: input.newReturnAt.toISOString(),
      surchargeBreakdown: surcharge.applied,
      subtotalBeforeTax
    }
  };
}
