import { describe, expect, it } from "vitest";
import { calculateExtensionPrice } from "../src/modules/pricing/extension-pricing";

const input = {
  pricingSnapshot: {
    hourlyRate: 100000,
    dailyRate: 700000,
    driverHourlyRate: 50000,
    driverDailyRate: 300000,
    extensionSurchargeRules: []
  },
  taxSnapshot: { vatRate: 0.1, taxInclusive: true },
  rentalMode: "SELF_DRIVE",
  previousReturnAt: new Date("2026-12-14T01:00:00Z"),
  newReturnAt: new Date("2026-12-14T03:00:00Z")
};
describe("extension price policy", () => {
  it("uses booking rates, separates included VAT and stores an auditable snapshot", () => {
    const result = calculateExtensionPrice(input);
    expect(result).toMatchObject({
      additionalBaseFee: 200000,
      driverFee: 0,
      surchargeAmount: 0,
      totalAmount: 200000,
      vatAmount: 18182
    });
    expect(result.pricingSnapshot).toMatchObject({
      hourlyRate: 100000,
      minimumHours: 1,
      subtotalBeforeTax: 181818,
      policy: "BOOKING_RATES_ADDITIONAL_PERIOD_V1"
    });
  });
  it("uses a one-hour minimum, rounds partial hours and caps at the daily rate", () => {
    expect(
      calculateExtensionPrice({ ...input, newReturnAt: new Date("2026-12-14T01:01:00Z") }).totalAmount
    ).toBe(100000);
    expect(
      calculateExtensionPrice({ ...input, newReturnAt: new Date("2026-12-14T02:01:00Z") }).totalAmount
    ).toBe(200000);
    expect(
      calculateExtensionPrice({ ...input, newReturnAt: new Date("2026-12-14T09:00:00Z") }).totalAmount
    ).toBe(700000);
  });
  it("calculates driver-only and with-driver fees and exclusive VAT", () => {
    expect(calculateExtensionPrice({ ...input, rentalMode: "DRIVER_ONLY" })).toMatchObject({
      additionalBaseFee: 0,
      driverFee: 100000,
      totalAmount: 100000
    });
    expect(
      calculateExtensionPrice({
        ...input,
        rentalMode: "WITH_DRIVER",
        taxSnapshot: { vatRate: 0.1, taxInclusive: false }
      })
    ).toMatchObject({ driverFee: 100000, totalAmount: 330000, vatAmount: 30000 });
  });
  it("does not invent surcharges for legacy bookings without frozen rules", () => {
    const { extensionSurchargeRules: _rules, ...legacy } = input.pricingSnapshot;
    expect(calculateExtensionPrice({ ...input, pricingSnapshot: legacy })).toMatchObject({
      surchargeAmount: 0,
      pricingSnapshot: { surchargeSource: "LEGACY_NO_ADDITIONAL_SURCHARGE" }
    });
  });
  it("rejects missing or invalid snapshots instead of substituting current prices", () => {
    for (const pricingSnapshot of [null, {}, { ...input.pricingSnapshot, hourlyRate: -1 }]) {
      expect(() => calculateExtensionPrice({ ...input, pricingSnapshot })).toThrow(/thieu bang gia/);
    }
    expect(() => calculateExtensionPrice({ ...input, taxSnapshot: null })).toThrow();
    expect(() =>
      calculateExtensionPrice({
        ...input,
        rentalMode: "WITH_DRIVER",
        pricingSnapshot: { ...input.pricingSnapshot, driverHourlyRate: 0 }
      })
    ).toThrow(/tai xe/);
  });
  it("applies only frozen rules valid during the additional period", () => {
    const rule = {
      id: "rule",
      name: "Frozen holiday",
      type: "HOLIDAY",
      multiplier: 1.5,
      fixedAmount: 10000,
      startMinute: null,
      endMinute: null,
      daysOfWeek: null,
      weatherConditions: null,
      activeFrom: "2026-12-14T00:00:00.000Z",
      activeTo: "2026-12-15T00:00:00.000Z"
    };
    const result = calculateExtensionPrice({
      ...input,
      pricingSnapshot: {
        ...input.pricingSnapshot,
        extensionSurchargeRules: [rule, { ...rule, id: "expired", activeTo: "2026-12-14T01:00:00.000Z" }]
      }
    });
    expect(result.surchargeAmount).toBe(110000);
    expect(result.pricingSnapshot.surchargeBreakdown).toHaveLength(1);
  });
});
