import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => {
  const tx = {
    rentalBooking: { updateMany: vi.fn() },
    payment: { updateMany: vi.fn() },
    promotionUsage: { deleteMany: vi.fn() },
    rentalStatusLog: { create: vi.fn() }
  };
  return {
    tx,
    prisma: {
      rentalBooking: { findMany: vi.fn() },
      $transaction: vi.fn(async (fn: (arg: typeof tx) => unknown) => fn(tx))
    },
    notify: vi.fn(),
    operations: vi.fn()
  };
});
vi.mock("../src/config/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("../src/realtime/socket", () => ({ notifyRental: mocks.notify }));
vi.mock("../src/modules/rentals/rental-operations.service", () => ({
  processOperationDeadlines: mocks.operations
}));
import { processRentalScheduleTick } from "../src/workers/rental-scheduler.worker";
describe("scheduler revalidates deadlines during mutation", () => {
  const now = new Date("2026-12-16T12:00:00Z");
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tx.rentalBooking.updateMany.mockResolvedValue({ count: 0 });
    mocks.operations.mockResolvedValue({ created: 0, expired: 0 });
  });
  it("does not expire payment when its deadline changed after scanning", async () => {
    mocks.prisma.rentalBooking.findMany.mockResolvedValueOnce([{ id: "pending" }]).mockResolvedValueOnce([]);
    await processRentalScheduleTick(now);
    expect(mocks.tx.rentalBooking.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "pending", status: "PENDING_PAYMENT", paymentExpiresAt: { lt: now } }
      })
    );
    expect(mocks.tx.payment.updateMany).not.toHaveBeenCalled();
    expect(mocks.tx.rentalStatusLog.create).not.toHaveBeenCalled();
  });
  it("does not mark a concurrently extended rental overdue", async () => {
    mocks.prisma.rentalBooking.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "extended" }]);
    await processRentalScheduleTick(now);
    expect(mocks.tx.rentalBooking.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "extended", status: "IN_RENTAL", returnAt: { lt: expect.any(Date) } }
      })
    );
    expect(mocks.tx.rentalStatusLog.create).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
    expect(mocks.operations).toHaveBeenCalledWith(now);
  });
});
