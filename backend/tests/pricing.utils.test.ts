import { describe, expect, it } from "vitest";
import {
  calculateDurationCharge,
  calculateRentalQuoteTotals,
  calculateRentalSettlement
} from "../src/modules/pricing/pricing.utils";

describe("calculateDurationCharge", () => {
  const pickup = new Date("2026-11-26T01:00:00.000Z");

  it("charges hourly rate below 8 hours and enforces minimum hours", () => {
    const oneHour = calculateDurationCharge(
      120_000,
      750_000,
      pickup,
      new Date("2026-11-26T02:00:00.000Z"),
      2
    );
    expect(oneHour.totalHours).toBe(2);
    expect(oneHour.amount).toBe(240_000);

    const fourHours = calculateDurationCharge(
      120_000,
      750_000,
      pickup,
      new Date("2026-11-26T05:00:00.000Z"),
      2
    );
    expect(fourHours.totalHours).toBe(4);
    expect(fourHours.amount).toBe(480_000);
  });

  it("caps >= 8 hours in a day to the daily rate", () => {
    const nineHours = calculateDurationCharge(120_000, 750_000, pickup, new Date("2026-11-26T10:00:00.000Z"));
    expect(nineHours.amount).toBe(750_000);

    const dayAndThreeHours = calculateDurationCharge(
      120_000,
      750_000,
      pickup,
      new Date("2026-11-27T04:00:00.000Z")
    );
    expect(dayAndThreeHours.fullDays).toBe(1);
    expect(dayAndThreeHours.remainingHours).toBe(3);
    expect(dayAndThreeHours.amount).toBe(1_110_000);
  });
});

describe("calculateRentalQuoteTotals", () => {
  it("extracts inclusive VAT, splits promo subsidies, and applies security deposit only for SELF_DRIVE", () => {
    const selfDrive = calculateRentalQuoteTotals({
      baseRentalFee: 1_500_000,
      surchargeAmount: 150_000,
      driverFee: 0,
      deliveryFee: 100_000,
      platformServiceFee: 75_000,
      tripInsuranceFee: 50_000,
      discountAmount: 200_000,
      platformShareRate: 0.75,
      vatRate: 0.1,
      taxInclusive: true,
      bookingDepositRate: 0.3,
      securityDepositAmount: 5_000_000,
      rentalMode: "SELF_DRIVE"
    });

    expect(selfDrive.grossSubtotal).toBe(1_875_000);
    expect(selfDrive.promoPlatformCost).toBe(150_000);
    expect(selfDrive.promoPartnerCost).toBe(50_000);
    expect(selfDrive.estimatedRentalTotal).toBe(1_675_000);
    expect(selfDrive.subtotalBeforeTax).toBe(1_522_727);
    expect(selfDrive.vatAmount).toBe(152_273);
    expect(selfDrive.bookingDepositAmount).toBe(502_500);
    expect(selfDrive.securityDepositAmount).toBe(5_000_000);

    const withDriver = calculateRentalQuoteTotals({
      baseRentalFee: 1_000_000,
      surchargeAmount: 0,
      driverFee: 400_000,
      deliveryFee: 0,
      platformServiceFee: 50_000,
      tripInsuranceFee: 0,
      discountAmount: 0,
      platformShareRate: 1,
      vatRate: 0.1,
      taxInclusive: false,
      bookingDepositRate: 0.3,
      securityDepositAmount: 5_000_000,
      rentalMode: "WITH_DRIVER"
    });

    expect(withDriver.subtotalBeforeTax).toBe(1_450_000);
    expect(withDriver.vatAmount).toBe(145_000);
    expect(withDriver.estimatedRentalTotal).toBe(1_595_000);
    expect(withDriver.securityDepositAmount).toBe(0);
  });
});

describe("calculateRentalSettlement", () => {
  it("computes Model A partner self-drive with VAT output, individual withholding, and passthrough toll deductions", () => {
    const result = calculateRentalSettlement({
      ownershipType: "PARTNER",
      rentalMode: "SELF_DRIVE",
      ownerTaxProfileType: "INDIVIDUAL",
      baseRentalFee: 1_500_000,
      surchargeAmount: 100_000,
      driverFee: 0,
      deliveryFee: 100_000,
      platformServiceFee: 80_000,
      tripInsuranceFee: 50_000,
      promoPlatformCost: 100_000,
      promoPartnerCost: 50_000,
      estimatedRentalTotal: 1_680_000,
      depositHeldAmount: 5_000_000,
      commissionRate: 0.15,
      driverCommissionRate: 0.1,
      vatRate: 0.1,
      partnerWithholdingRate: 0.05,
      driverWithholdingRate: 0.015,
      extraCharges: [
        { amount: 200_000, taxable: true, vatAmount: 18_182, beneficiary: "OWNER" },
        { amount: 300_000, taxable: false, vatAmount: 0, beneficiary: "OWNER" }
      ]
    });

    expect(result.extraChargesTotal).toBe(500_000);
    expect(result.extraTaxableTotal).toBe(200_000);
    expect(result.extraPassthroughTotal).toBe(300_000);
    expect(result.finalTotal).toBe(2_180_000);
    expect(result.depositDeductedAmount).toBe(500_000);
    expect(result.depositRefundedAmount).toBe(4_500_000);

    // Owner commissionable base = (1,500,000 + 100,000 - 50,000) + 200,000 = 1,750,000
    // Platform commission = 15% * 1,750,000 = 262,500
    expect(result.platformCommissionAmount).toBe(262_500);
    // Platform gross = serviceFee (80k) + insurance (50k) + commission (262.5k) = 392,500
    expect(result.platformGrossRevenue).toBe(392_500);
    expect(result.platformOutputVat).toBe(35_682);
    expect(result.platformNetRevenue).toBe(356_818);

    // Partner gross before tax = (1,750,000 - 262,500) + delivery (100,000) = 1,587,500
    // Withholding 5% = 79,375; partnerNet = (1,587,500 - 79,375) + passthrough (300,000) = 1,808,125
    expect(result.ownerTaxWithheld).toBe(79_375);
    expect(result.driverTaxWithheld).toBe(0);
    expect(result.partnerNetAmount).toBe(1_808_125);
  });

  it("assigns full vehicle revenue to platform for Model B and separates Model C freelance driver payout", () => {
    const result = calculateRentalSettlement({
      ownershipType: "PLATFORM",
      rentalMode: "WITH_DRIVER",
      driverEmploymentType: "FREELANCE_PARTNER",
      baseRentalFee: 1_000_000,
      surchargeAmount: 0,
      driverFee: 500_000,
      deliveryFee: 0,
      platformServiceFee: 50_000,
      tripInsuranceFee: 0,
      promoPlatformCost: 0,
      promoPartnerCost: 0,
      estimatedRentalTotal: 1_550_000,
      depositHeldAmount: 0,
      commissionRate: 0.15,
      driverCommissionRate: 0.1,
      vatRate: 0.1,
      partnerWithholdingRate: 0.05,
      driverWithholdingRate: 0.015,
      extraCharges: []
    });

    // Driver: 500,000 gross -> 50,000 commission (10%) -> 450,000 after commission -> 6,750 tax (1.5%) -> 443,250 net
    expect(result.driverTaxWithheld).toBe(6_750);
    expect(result.driverNetAmount).toBe(443_250);
    // Platform gross: baseRentalFee (1,000,000) + serviceFee (50,000) + driverCommission (50,000) = 1,100,000
    expect(result.platformGrossRevenue).toBe(1_100_000);
    expect(result.platformOutputVat).toBe(100_000);
    expect(result.platformNetRevenue).toBe(1_000_000);
    expect(result.partnerNetAmount).toBe(0);
  });

  it("supports DRIVER_ONLY private driver rentals with zero vehicle fee, zero security deposit, and driver commission settlement", () => {
    const quote = calculateRentalQuoteTotals({
      baseRentalFee: 0,
      surchargeAmount: 0,
      driverFee: 600_000,
      deliveryFee: 0,
      platformServiceFee: 0,
      tripInsuranceFee: 0,
      discountAmount: 0,
      platformShareRate: 1,
      vatRate: 0.1,
      taxInclusive: true,
      bookingDepositRate: 0.3,
      securityDepositAmount: 5_000_000,
      rentalMode: "DRIVER_ONLY"
    });
    expect(quote.estimatedRentalTotal).toBe(600_000);
    expect(quote.securityDepositAmount).toBe(0);

    const settlement = calculateRentalSettlement({
      ownershipType: null,
      rentalMode: "DRIVER_ONLY",
      driverEmploymentType: "FREELANCE_PARTNER",
      baseRentalFee: 0,
      surchargeAmount: 0,
      driverFee: 600_000,
      deliveryFee: 0,
      platformServiceFee: 0,
      tripInsuranceFee: 0,
      promoPlatformCost: 0,
      promoPartnerCost: 0,
      estimatedRentalTotal: 600_000,
      depositHeldAmount: 0,
      commissionRate: 0,
      driverCommissionRate: 0.1,
      vatRate: 0.1,
      partnerWithholdingRate: 0.05,
      driverWithholdingRate: 0.045,
      extraCharges: []
    });
    // Driver gross 600,000 -> 10% commission 60,000 -> 540,000 -> 4.5% withholding 24,300 -> 515,700 net
    expect(settlement.platformCommissionAmount).toBe(60_000);
    expect(settlement.platformGrossRevenue).toBe(60_000);
    expect(settlement.driverTaxWithheld).toBe(24_300);
    expect(settlement.driverNetAmount).toBe(515_700);
    expect(settlement.partnerNetAmount).toBe(0);
  });
});
