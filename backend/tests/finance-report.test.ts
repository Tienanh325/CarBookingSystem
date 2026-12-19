import { describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => {
  const tx = { auditLog: { create: vi.fn() } };
  return {
    prismaMock: {
      rentalBooking: { aggregate: vi.fn() },
      ownerWalletTransaction: { aggregate: vi.fn() },
      walletTransaction: { aggregate: vi.fn() },
      payment: { aggregate: vi.fn() },
      customerWalletTransaction: { aggregate: vi.fn() },
      withdrawalRequest: { aggregate: vi.fn() },
      taxWithholding: { aggregate: vi.fn() },
      operatingExpense: { aggregate: vi.fn() },
      customerWallet: { aggregate: vi.fn() },
      $transaction: vi.fn(async (cb: (client: typeof tx) => unknown) => cb(tx))
    }
  };
});

vi.mock("../src/config/prisma", () => ({ prisma: prismaMock }));

import { financeCsvReport, reportWindow, revenueCsvRows } from "../src/modules/admin/finance-report.service";

describe("finance report window", () => {
  it("uses exact Asia/Saigon day boundaries", () => {
    const window = reportWindow("day", "2026-10-11");

    expect(window.key).toBe("2026-10-11");
    expect(window.start.toISOString()).toBe("2026-10-10T17:00:00.000Z");
    expect(window.end.toISOString()).toBe("2026-10-11T17:00:00.000Z");
  });

  it("advances a calendar month in Asia/Saigon instead of a UTC month", () => {
    const march = reportWindow("month", "2026-03");
    const december = reportWindow("month", "2026-12");

    expect(march.start.toISOString()).toBe("2026-02-28T17:00:00.000Z");
    expect(march.end.toISOString()).toBe("2026-03-31T17:00:00.000Z");
    expect(december.end.toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });

  it("rejects impossible or incorrectly shaped dates", () => {
    expect(() => reportWindow("day", "2026-02-31")).toThrow("Ngày báo cáo không hợp lệ.");
    expect(() => reportWindow("day", "2026-10")).toThrow("Ngày báo cáo không hợp lệ.");
    expect(() => reportWindow("month", "2026-13")).toThrow("Ngày báo cáo không hợp lệ.");
  });
});

describe("finance report revenue rows and CSV export", () => {
  it("uses explicit gross, refund and net metrics without a legacy total alias", () => {
    expect(
      revenueCsvRows({
        capturedAmount: "250000",
        capturedCount: 4,
        refundedAmount: "50000",
        refundedCount: 1
      })
    ).toEqual([
      ["GROSS_REVENUE", 250000, 4],
      ["REFUNDED_REVENUE", 50000, 1],
      ["NET_REVENUE", 200000, 4]
    ]);
  });

  it("exports all GoRent tax, deposit, expense, and net profit CSV lines", async () => {
    prismaMock.rentalBooking.aggregate.mockResolvedValue({
      _sum: {
        finalTotal: "2000000",
        platformGrossRevenue: "440000",
        platformNetRevenue: "400000",
        promoPlatformCost: "50000",
        depositDeductedAmount: "200000",
        depositRefundedAmount: "4800000"
      },
      _count: 2
    });
    prismaMock.ownerWalletTransaction.aggregate.mockResolvedValue({ _sum: { amount: "-200000" }, _count: 1 });
    prismaMock.walletTransaction.aggregate.mockResolvedValue({ _sum: { amount: "-50000" }, _count: 1 });
    prismaMock.payment.aggregate.mockResolvedValue({ _sum: { capturedAmount: "0" }, _count: 0 });
    prismaMock.customerWalletTransaction.aggregate
      .mockResolvedValueOnce({ _sum: { amount: "5000000" }, _count: 1 })
      .mockResolvedValueOnce({ _sum: { amount: "0" }, _count: 0 });
    prismaMock.withdrawalRequest.aggregate.mockResolvedValue({ _sum: { amount: "100000" }, _count: 1 });
    prismaMock.taxWithholding.aggregate.mockResolvedValue({ _sum: { taxAmount: "65000" }, _count: 2 });
    prismaMock.operatingExpense.aggregate.mockResolvedValue({ _sum: { amount: "80000" }, _count: 1 });
    prismaMock.customerWallet.aggregate.mockResolvedValue({ _sum: { heldBalance: "5000000" } });

    const report = await financeCsvReport("admin-1", { period: "day", date: "2026-10-15" });
    expect(report.filename).toBe("gorent-finance-day-2026-10-15.csv");
    for (const metric of [
      "GMV,2000000,2,VND",
      "DEPOSIT_HELD,5000000,0,VND",
      "PLATFORM_GROSS_REVENUE,440000,2,VND",
      "OUTPUT_VAT,40000,2,VND",
      "PLATFORM_NET_REVENUE,400000,2,VND",
      "WITHHOLDING_TAX,65000,2,VND",
      "OPERATING_EXPENSES,80000,1,VND",
      "PROMO_SUBSIDY,50000,2,VND",
      "NET_PROFIT,270000,2,VND"
    ]) {
      expect(report.csv).toContain(metric);
    }
  });
});
