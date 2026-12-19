import { describe, expect, it, vi } from "vitest";
import { licenseSatisfies } from "../src/modules/kyc/kyc.service";
import { estimateRentalSchema } from "../src/modules/rentals/rental.schemas";
import { assertDriverAvailableTx, assertVehicleAvailableTx } from "../src/modules/rentals/rental.service";
import { activeRentalLockWhere } from "../src/modules/vehicles/vehicle.service";

describe("rental availability, KYC license rank, and schema validation", () => {
  it("locks non-expired PENDING_PAYMENT bookings alongside active rental states", () => {
    const now = new Date("2026-11-26T00:00:00.000Z");
    const where = activeRentalLockWhere(now);
    expect(where).toMatchObject({
      OR: [
        {
          status: {
            in: expect.arrayContaining([
              "PENDING_CONFIRMATION",
              "CONFIRMED",
              "DRIVER_ASSIGNED",
              "IN_RENTAL",
              "OVERDUE",
              "RETURN_INSPECTION",
              "DISPUTED"
            ])
          }
        },
        {
          status: "PENDING_PAYMENT",
          OR: [{ paymentExpiresAt: null }, { paymentExpiresAt: { gt: now } }]
        }
      ]
    });
  });

  it("rejects overlapping maintenance blocks and schedule conflicts inside turnaround buffer", async () => {
    const pickupAt = new Date("2026-11-27T02:00:00.000Z");
    const returnAt = new Date("2026-11-28T02:00:00.000Z");

    const blockedTx = {
      vehicle: { update: vi.fn().mockResolvedValue({ bufferMinutes: 60 }) },
      rentalLeg: { findMany: vi.fn().mockResolvedValue([]) },
      vehicleAvailabilityBlock: { findMany: vi.fn().mockResolvedValue([{ id: "blk-1" }]) },
      rentalBooking: { findMany: vi.fn().mockResolvedValue([]) }
    } as never;

    await expect(assertVehicleAvailableTx(blockedTx, "veh-1", pickupAt, returnAt, 60)).rejects.toMatchObject({
      statusCode: 409,
      code: "VEHICLE_BLOCKED"
    });

    const conflictTx = {
      vehicle: { update: vi.fn().mockResolvedValue({ bufferMinutes: 60 }) },
      rentalLeg: { findMany: vi.fn().mockResolvedValue([]) },
      vehicleAvailabilityBlock: { findMany: vi.fn().mockResolvedValue([]) },
      rentalBooking: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "r-existing",
            legs: [],
            bookingCode: "GRT-261127-AAAA",
            pickupAt,
            returnAt
          }
        ])
      }
    };

    await expect(
      assertVehicleAvailableTx(conflictTx as never, "veh-1", pickupAt, returnAt, 60)
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "VEHICLE_SCHEDULE_CONFLICT"
    });
    expect(conflictTx.rentalBooking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          vehicleId: "veh-1",
          pickupAt: { lt: new Date(returnAt.getTime() + 60 * 60_000) },
          returnAt: { gt: new Date(pickupAt.getTime() - 60 * 60_000) }
        })
      })
    );
  });

  it("5.5 keeps turnaround time on the returned car after a swap", async () => {
    const start = new Date("2026-12-18T09:30:00Z"),
      end = new Date("2026-12-18T11:00:00Z");
    const tx = {
      vehicle: { update: vi.fn().mockResolvedValue({ bufferMinutes: 60 }) },
      rentalBooking: { findMany: vi.fn().mockResolvedValue([]) },
      vehicleAvailabilityBlock: { findMany: vi.fn().mockResolvedValue([]) },
      rentalLeg: {
        findMany: vi.fn().mockResolvedValue([
          {
            rentalId: "prior",
            rental: { bookingCode: "A" },
            startAt: new Date("2026-12-18T08:00:00Z"),
            endAt: new Date("2026-12-18T09:00:00Z")
          }
        ])
      }
    };
    await expect(assertVehicleAvailableTx(tx as never, "car", start, end, 60)).rejects.toMatchObject({
      code: "VEHICLE_SCHEDULE_CONFLICT"
    });
    expect(tx.rentalLeg.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ vehicleId: "car", endAt: { gt: new Date("2026-12-18T08:30:00Z") } })
      })
    );
  });
  it("rejects unapproved or double-booked drivers", async () => {
    const tx = {
      driverProfile: { update: vi.fn().mockResolvedValue({ verificationStatus: "PENDING" }) },
      rentalBooking: { findFirst: vi.fn() }
    } as never;

    await expect(
      assertDriverAvailableTx(tx, "drv-1", new Date(), new Date(Date.now() + 3_600_000))
    ).rejects.toMatchObject({ statusCode: 422, code: "DRIVER_NOT_APPROVED" });
  });

  it("checks Vietnamese driver license hierarchy for self-drive rentals", () => {
    expect(licenseSatisfies("B2", "B1")).toBe(true);
    expect(licenseSatisfies("C", "B2")).toBe(true);
    expect(licenseSatisfies("A1", "B1")).toBe(false);
    expect(licenseSatisfies("A", "A1")).toBe(true);
    expect(licenseSatisfies(null, "A1")).toBe(false);
  });

  it("validates estimateRentalSchema fields", () => {
    const ok = estimateRentalSchema.safeParse({
      vehicleId: "550e8400-e29b-41d4-a716-446655440000",
      pickupAt: "2026-11-27T08:00:00.000Z",
      returnAt: "2026-11-28T08:00:00.000Z",
      rentalMode: "SELF_DRIVE",
      pickupMethod: "DELIVERY",
      deliveryPoint: { address: "123 Le Loi, Quan 1", lat: 10.77, lng: 106.7 }
    });
    expect(ok.success).toBe(true);
  });
});
