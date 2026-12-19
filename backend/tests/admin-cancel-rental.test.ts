import { RentalStatus } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { notifyRentalMock, prismaMock, settleCancelledRentalPaymentMock, txMock } = vi.hoisted(() => {
  const tx = {
    auditLog: { create: vi.fn() },
    driverProfile: { update: vi.fn() },
    promotionUsage: { deleteMany: vi.fn() },
    rentalLeg: { count: vi.fn().mockResolvedValue(0) },
    rentalBooking: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUnique: vi.fn(),
      update: vi.fn()
    },
    rentalStatusLog: { create: vi.fn() }
  };

  return {
    notifyRentalMock: vi.fn(),
    prismaMock: {
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx))
    },
    settleCancelledRentalPaymentMock: vi.fn(),
    txMock: tx
  };
});

vi.mock("../src/config/prisma", () => ({ prisma: prismaMock }));
vi.mock("../src/realtime/socket", () => ({ emitAdmin: vi.fn(), notifyRental: notifyRentalMock }));
vi.mock("../src/modules/wallets/wallet.service", () => ({
  settleCancelledRentalPayment: settleCancelledRentalPaymentMock
}));
vi.mock("../src/modules/rentals/rental.service", () => ({
  assertDriverAvailableTx: vi.fn(),
  finalizeRentalSettlementTx: vi.fn(),
  rentalInclude: {}
}));

import { cancelRental } from "../src/modules/admin/admin.service";

const rentalId = "rental-confirmed";
const actorId = "admin-user";
const reason = "Xe gap su co ky thuat truoc gio giao";

describe("admin rental cancellation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    txMock.rentalBooking.findUnique.mockResolvedValue({
      id: rentalId,
      status: RentalStatus.DRIVER_ASSIGNED,
      driverId: "driver-1",
      depositHeldAmount: 5_000_000
    });
    txMock.rentalBooking.update.mockResolvedValue({
      id: rentalId,
      status: RentalStatus.CANCELLED_BY_SYSTEM,
      driverId: "driver-1"
    });
  });

  it("cancels an active booking, frees driver, releases deposit/payment, and writes audit logs", async () => {
    const result = await cancelRental(rentalId, reason, actorId);

    expect(txMock.rentalBooking.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: rentalId },
        data: expect.objectContaining({
          status: RentalStatus.CANCELLED_BY_SYSTEM,
          cancelReason: reason,
          cancellationFee: 0,
          finalTotal: 0,
          depositRefundedAmount: 5_000_000
        })
      })
    );
    expect(txMock.driverProfile.update).toHaveBeenCalledWith({
      where: { id: "driver-1" },
      data: { onlineStatus: "ONLINE" }
    });
    expect(txMock.promotionUsage.deleteMany).toHaveBeenCalledWith({ where: { rentalId } });
    expect(settleCancelledRentalPaymentMock).toHaveBeenCalledWith(txMock, rentalId, 0, actorId);
    expect(txMock.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId,
        action: "RENTAL_CANCELLED_BY_ADMIN",
        entityId: rentalId
      })
    });
    expect(notifyRentalMock).toHaveBeenCalledWith(rentalId, "rental.status.changed");
    expect(result).toMatchObject({ id: rentalId, status: RentalStatus.CANCELLED_BY_SYSTEM });
  });

  it("5.5 rejects cancellation that bypasses leg settlement", async () => {
    txMock.rentalBooking.findUnique.mockResolvedValue({ id: rentalId, status: RentalStatus.IN_RENTAL });
    txMock.rentalLeg.count.mockResolvedValueOnce(2);
    await expect(cancelRental(rentalId, reason, actorId)).rejects.toMatchObject({
      code: "LEGS_REQUIRE_SETTLEMENT"
    });
    expect(settleCancelledRentalPaymentMock).not.toHaveBeenCalled();
  });

  it.each([
    RentalStatus.COMPLETED,
    RentalStatus.CANCELLED_BY_CUSTOMER,
    RentalStatus.CANCELLED_BY_OWNER,
    RentalStatus.CANCELLED_BY_SYSTEM,
    RentalStatus.EXPIRED
  ])("rejects terminal status %s", async (status) => {
    txMock.rentalBooking.findUnique.mockResolvedValue({
      id: rentalId,
      status,
      driverId: null,
      depositHeldAmount: 0
    });

    await expect(cancelRental(rentalId, reason, actorId)).rejects.toMatchObject({
      statusCode: 409,
      code: "RENTAL_INVALID_STATUS"
    });
    expect(txMock.rentalBooking.update).not.toHaveBeenCalled();
    expect(settleCancelledRentalPaymentMock).not.toHaveBeenCalled();
  });
});
