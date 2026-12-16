import { describe, expect, it } from "vitest";
import {
  beforeHandover,
  noShowEligible,
  responseDeadline
} from "../src/modules/rentals/rental-operations.policy";
import {
  noShowSchema,
  replacementSchema,
  responseSchema
} from "../src/modules/rentals/rental-operations.controller";

describe("rental operation policy", () => {
  const pickupAt = new Date("2026-12-16T08:00:00+07:00");
  it("allows no-show at the grace boundary only", () => {
    const rental = { status: "CONFIRMED", pickupAt, actualStartAt: null };
    expect(noShowEligible(rental, new Date(pickupAt.getTime() + 3599999))).toBe(false);
    expect(noShowEligible(rental, new Date(pickupAt.getTime() + 3600000))).toBe(true);
  });
  it("never classifies started or cancelled rentals as no-show", () => {
    for (const status of [
      "IN_RENTAL",
      "OVERDUE",
      "COMPLETED",
      "RETURN_INSPECTION",
      "CANCELLED_BY_SYSTEM",
      "PENDING_PAYMENT",
      "PENDING_CONFIRMATION"
    ])
      expect(noShowEligible({ status, pickupAt, actualStartAt: null }, new Date("2027-01-01"))).toBe(false);
    expect(
      noShowEligible(
        { status: "READY_FOR_HANDOVER", pickupAt, actualStartAt: pickupAt },
        new Date("2027-01-01")
      )
    ).toBe(false);
    expect(beforeHandover("DRIVER_ASSIGNED")).toBe(true);
  });
  it("caps owner response deadline at pickup", () => {
    const entered = new Date(pickupAt.getTime() - 1800000);
    expect(responseDeadline("PENDING_CONFIRMATION", entered, pickupAt)).toEqual(pickupAt);
    expect(
      responseDeadline("PENDING_CONFIRMATION", new Date(pickupAt.getTime() - 10800000), pickupAt)
    ).toEqual(new Date(pickupAt.getTime() - 3600000));
  });
  it("uses separate handover and return deadlines without defaulting to updatedAt", () => {
    expect(responseDeadline("READY_FOR_HANDOVER", pickupAt, pickupAt)?.getTime()).toBe(
      pickupAt.getTime() + 7200000
    );
    expect(responseDeadline("RETURN_INSPECTION", pickupAt, pickupAt)?.getTime()).toBe(
      pickupAt.getTime() + 86400000
    );
    expect(responseDeadline("COMPLETED", pickupAt, pickupAt)).toBeNull();
  });
  it("requires contact confirmation and a meaningful reason", () => {
    expect(
      noShowSchema.safeParse({ reason: "Đã gọi khách và xác minh", contactConfirmed: true }).success
    ).toBe(true);
    for (const input of [
      { reason: "Đã gọi khách và xác minh" },
      { reason: "Đã gọi khách và xác minh", contactConfirmed: false },
      { reason: "   ", contactConfirmed: true }
    ])
      expect(noShowSchema.safeParse(input).success).toBe(false);
  });
  it("requires a real target identifier and explicit boolean decision", () => {
    expect(replacementSchema.safeParse({ vehicleId: "bad", reason: "Xe cũ cần bảo dưỡng" }).success).toBe(
      false
    );
    expect(responseSchema.safeParse({ accept: "true" }).success).toBe(false);
    expect(responseSchema.parse({ accept: false })).toEqual({ accept: false });
  });
});
