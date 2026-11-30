import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    user: { count: vi.fn() },
    ownerProfile: { count: vi.fn() },
    driverProfile: { count: vi.fn() },
    vehicle: { count: vi.fn() },
    rentalBooking: { count: vi.fn(), aggregate: vi.fn(), findMany: vi.fn(), groupBy: vi.fn() },
    customerDocument: { count: vi.fn() },
    customerWalletTransaction: { aggregate: vi.fn(), findMany: vi.fn() },
    taxWithholding: { aggregate: vi.fn() },
    operatingExpense: { aggregate: vi.fn(), findMany: vi.fn() },
    customerWallet: { aggregate: vi.fn() }
  }
}));

vi.mock("../src/config/prisma", () => ({ prisma: prismaMock }));
vi.mock("../src/realtime/socket", () => ({ emitAdmin: vi.fn(), notifyRental: vi.fn() }));
vi.mock("../src/modules/wallets/wallet.service", () => ({
  settleCancelledRentalPayment: vi.fn()
}));
vi.mock("../src/modules/rentals/rental.service", () => ({
  assertDriverAvailableTx: vi.fn(),
  finalizeRentalSettlementTx: vi.fn(),
  rentalInclude: {}
}));

import { dashboard } from "../src/modules/admin/admin.service";

describe("admin dashboard financial contract", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-15T10:00:00.000Z"));
    vi.clearAllMocks();

    prismaMock.user.count.mockResolvedValue(12);
    prismaMock.ownerProfile.count.mockResolvedValue(3);
    prismaMock.driverProfile.count.mockResolvedValue(4);
    prismaMock.vehicle.count.mockResolvedValueOnce(10).mockResolvedValueOnce(4).mockResolvedValueOnce(6);
    prismaMock.rentalBooking.count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(8)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1);
    prismaMock.customerDocument.count.mockResolvedValue(2);
    prismaMock.rentalBooking.aggregate.mockResolvedValue({
      _sum: {
        finalTotal: "2500000",
        platformGrossRevenue: "550000",
        platformNetRevenue: "500000",
        promoPlatformCost: "50000"
      }
    });
    prismaMock.customerWalletTransaction.aggregate.mockResolvedValue({ _sum: { amount: "50000" } });
    prismaMock.taxWithholding.aggregate.mockResolvedValue({ _sum: { taxAmount: "80000" } });
    prismaMock.operatingExpense.aggregate.mockResolvedValue({ _sum: { amount: "100000" } });
    prismaMock.customerWallet.aggregate.mockResolvedValue({ _sum: { heldBalance: "5000000" } });

    prismaMock.rentalBooking.findMany.mockResolvedValue([
      {
        finalTotal: "1500000",
        platformGrossRevenue: "330000",
        platformNetRevenue: "300000",
        promoPlatformCost: "50000",
        completedAt: new Date("2026-10-14T08:00:00.000Z")
      },
      {
        finalTotal: "1000000",
        platformGrossRevenue: "220000",
        platformNetRevenue: "200000",
        promoPlatformCost: "0",
        completedAt: new Date("2026-10-14T12:00:00.000Z")
      }
    ]);
    prismaMock.operatingExpense.findMany.mockResolvedValue([
      { amount: "100000", incurredAt: new Date("2026-10-14T09:00:00.000Z") }
    ]);
    prismaMock.customerWalletTransaction.findMany.mockResolvedValue([
      { amount: "50000", createdAt: new Date("2026-10-14T13:00:00.000Z") }
    ]);
    prismaMock.rentalBooking.groupBy.mockResolvedValue([{ status: "COMPLETED", _count: 8 }]);
  });

  afterEach(() => vi.useRealTimers());

  it("returns full rental GMV, deposits, VAT, withholding taxes, expenses, and net profit metrics", async () => {
    const result = await dashboard();

    expect(result).toMatchObject({
      totalUsers: 12,
      totalOwners: 3,
      totalDrivers: 4,
      totalVehicles: 10,
      platformVehicles: 4,
      partnerVehicles: 6,
      pendingKycCount: 2,
      gmv: 2_500_000,
      depositHeld: 5_000_000,
      platformGrossRevenue: 550_000,
      outputVatAmount: 50_000,
      platformNetRevenue: 500_000,
      refundedRevenue: 50_000,
      withholdingTaxAmount: 80_000,
      operatingExpenses: 100_000,
      promoSubsidyCost: 50_000,
      netOperatingProfit: 300_000
    });

    expect(result.dailyFinancials).toHaveLength(7);
    expect(result.dailyFinancials).toContainEqual({
      day: "2026-10-14",
      grossRevenue: 550_000,
      netRevenue: 500_000,
      operatingExpenses: 150_000,
      netProfit: 300_000,
      gmv: 2_500_000
    });
  });
});
