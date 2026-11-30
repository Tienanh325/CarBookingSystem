import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { prisma } from "../src/config/prisma";
import { decoratePaymentWithVietQr } from "../src/modules/payments/payment.service";
import { getRentalById, listRentals } from "../src/modules/rentals/rental.service";

vi.mock("../src/config/prisma", () => ({
  prisma: {
    rentalBooking: {
      findMany: vi.fn(),
      findUnique: vi.fn()
    },
    ownerProfile: { findUnique: vi.fn() },
    driverProfile: { findUnique: vi.fn() }
  }
}));

const customerId = "customer-1";
const payment = {
  method: "VIETQR" as const,
  paymentReference: "RENTAL123",
  expiresAt: new Date("2026-11-26T10:15:00.000Z"),
  amount: 6_500_000
};

function rentalFixture() {
  return {
    id: "550e8400-e29b-41d4-a716-446655440000",
    customerId,
    owner: null,
    driver: null,
    payments: [{ ...payment }]
  };
}

function expectDecoratedPayment(rental: unknown) {
  expect(rental).toMatchObject({
    startPin: expect.stringMatching(/^\d{4}$/),
    payments: [
      {
        method: "VIETQR",
        paymentReference: "RENTAL123",
        vietQr: {
          provider: "VIETQR",
          reference: "RENTAL123",
          amount: 6_500_000,
          expiresAt: payment.expiresAt
        }
      }
    ]
  });
  expect((rental as { payments: Array<{ vietQr: { qrUrl: string } }> }).payments[0].vietQr.qrUrl).toContain(
    "addInfo=RENTAL123"
  );
}

describe("rental payment presentation", () => {
  beforeEach(() => vi.clearAllMocks());

  it("decorates VietQR details in rental list responses", async () => {
    (prisma.rentalBooking.findMany as Mock).mockResolvedValue([rentalFixture()]);

    const rentals = await listRentals(customerId, ["CUSTOMER"], "customer");

    expect(rentals).toHaveLength(1);
    expectDecoratedPayment(rentals[0]);
  });

  it("decorates VietQR details in an individual rental response and hides PIN from admin", async () => {
    (prisma.rentalBooking.findUnique as Mock).mockResolvedValue(rentalFixture());

    expectDecoratedPayment(
      await getRentalById("550e8400-e29b-41d4-a716-446655440000", customerId, ["CUSTOMER"])
    );

    const adminView = await getRentalById("550e8400-e29b-41d4-a716-446655440000", "admin-1", ["ADMIN"]);
    expect(adminView).not.toHaveProperty("startPin");
  });

  it("preserves non-VietQR payments without generating transfer details", () => {
    expect(
      decoratePaymentWithVietQr({
        ...payment,
        method: "WALLET"
      })
    ).toMatchObject({ method: "WALLET", amount: 6_500_000, vietQr: null });
  });
});
