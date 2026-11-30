import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  aggregateFinancialTotals,
  computePlatformProfitSummary,
  financialTotals
} from "../src/modules/admin/financial-metrics";

describe("financial reporting totals", () => {
  it("reports captured revenue as both gross and net when there are no refunds", () => {
    expect(financialTotals(new Prisma.Decimal("125000.50"), null)).toEqual({
      grossRevenue: 125000.5,
      refundedRevenue: 0,
      netRevenue: 125000.5
    });
  });

  it("separates partial and full refunds from gross revenue", () => {
    expect(financialTotals("100000", "25000")).toEqual({
      grossRevenue: 100000,
      refundedRevenue: 25000,
      netRevenue: 75000
    });
  });

  it("aggregates Decimal values before converting the result to numbers", () => {
    expect(
      aggregateFinancialTotals([
        { capturedAmount: new Prisma.Decimal("100.10"), refundedAmount: new Prisma.Decimal("0.10") },
        { capturedAmount: new Prisma.Decimal("200.20") },
        { refundedAmount: new Prisma.Decimal("50.05") }
      ])
    ).toEqual({
      grossRevenue: 300.3,
      refundedRevenue: 50.15,
      netRevenue: 250.15
    });
  });

  it("separates GMV, held security deposits, output VAT, withholding tax, expenses, and net operating profit", () => {
    const summary = computePlatformProfitSummary({
      gmv: "2180000",
      depositHeld: "5000000",
      platformGrossRevenue: "550000",
      platformNetRevenue: "500000",
      refundedRevenue: "50000",
      withholdingTaxAmount: "86125",
      operatingExpenses: "120000",
      promoSubsidyCost: "80000"
    });

    expect(summary).toEqual({
      gmv: 2_180_000,
      depositHeld: 5_000_000,
      platformGrossRevenue: 550_000,
      outputVatAmount: 50_000,
      platformNetRevenue: 500_000,
      refundedRevenue: 50_000,
      withholdingTaxAmount: 86_125,
      operatingExpenses: 120_000,
      promoSubsidyCost: 80_000,
      netOperatingProfit: 250_000
    });
  });

  it("rejects negative source amounts", () => {
    expect(() => financialTotals(-1, 0)).toThrow("capturedAmount must be a finite non-negative amount");
    expect(() => financialTotals(0, -1)).toThrow("refundedAmount must be a finite non-negative amount");
  });
});
