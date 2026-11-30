import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { prisma } from "../src/config/prisma";
import { getRentalPayment } from "../src/modules/payments/payment.service";

vi.mock("../src/config/prisma", () => ({
  prisma: {
    payment: {
      findFirst: vi.fn()
    }
  }
}));

const rentalId = "rental-1";
const payment = {
  id: "payment-1",
  rentalId,
  method: "VIETQR" as const,
  paymentReference: "RENTAL123",
  amount: 1_500_000,
  expiresAt: new Date("2026-11-26T10:15:00.000Z"),
  rental: { id: rentalId, bookingCode: "GRT-261126-ABCD", status: "COMPLETED", paymentMethod: "VIETQR" },
  refundRequests: []
};

describe("rental payment access", () => {
  beforeEach(() => vi.clearAllMocks());

  it("allows an admin to retrieve a payment for any customer rental", async () => {
    (prisma.payment.findFirst as Mock).mockResolvedValue(payment);

    const result = await getRentalPayment("admin-1", rentalId, ["ADMIN"]);

    expect(prisma.payment.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { rentalId } }));
    expect(result).toMatchObject({
      id: "payment-1",
      vietQr: { provider: "VIETQR", reference: "RENTAL123", amount: 1_500_000 }
    });
  });

  it("allows a customer to retrieve their own rental payment", async () => {
    (prisma.payment.findFirst as Mock).mockResolvedValue(payment);

    await getRentalPayment("customer-1", rentalId, ["CUSTOMER"]);

    expect(prisma.payment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { rentalId, rental: { customerId: "customer-1" } }
      })
    );
  });

  it("denies cross-customer access without revealing whether the payment exists", async () => {
    (prisma.payment.findFirst as Mock).mockResolvedValue(null);

    await expect(getRentalPayment("customer-2", rentalId, ["CUSTOMER"])).rejects.toMatchObject({
      statusCode: 404,
      code: "PAYMENT_NOT_FOUND"
    });
    expect(prisma.payment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { rentalId, rental: { customerId: "customer-2" } }
      })
    );
  });
});
