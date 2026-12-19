import { describe, it, expect } from "vitest";
import { evaluateRating } from "../src/modules/rentals/rental-rating";
import { rateRentalSchema } from "../src/modules/rentals/rental.schemas";

describe("post-trip rating policy", () => {
  const platform = { vehicleId: "vehicle", ownerId: null, driverId: null };
  it("does not assign a default service or accept an unrelated target", () => {
    expect(rateRentalSchema.parse({ vehicleScore: 5 })).toEqual({ vehicleScore: 5 });
    for (const data of [
      {},
      { vehicleScore: 0 },
      { vehicleScore: 6 },
      { vehicleScore: 1.5 },
      { vehicleScore: 4, serviceScore: 1 },
      { ownerScore: 2, ownerComment: "x".repeat(501) }
    ])
      expect(rateRentalSchema.safeParse(data).success).toBe(false);
    expect(() => evaluateRating(platform, { vehicleScore: 4, ownerScore: 3 })).toThrow();
    expect(() => evaluateRating(platform, { vehicleScore: 4, driverComment: "Sai tài xế" })).toThrow();
  });
  it("requires every participating party and only the driver for a private trip", () => {
    expect(() =>
      evaluateRating(
        { ...platform, ownerId: "owner", driverId: "driver" },
        { vehicleScore: 5, ownerScore: 4 }
      )
    ).toThrow();
    expect(
      evaluateRating({ vehicleId: null, driverId: "driver", ownerId: null }, { driverScore: 4 }).priority
    ).toBeNull();
  });
  it.each([
    [1, "HIGH"],
    [2, "HIGH"],
    [3, "MEDIUM"],
    [4, null],
    [5, null]
  ] as const)("classifies minimum score %i", (score, priority) => {
    const decision = evaluateRating(
      { ...platform, ownerId: "owner", driverId: "driver" },
      { vehicleScore: 5, ownerScore: score, driverScore: 5, ownerComment: "Giao xe" }
    );
    expect(decision.priority).toBe(priority);
    expect(decision.description).toContain("Chủ xe " + score + "/5 · Giao xe");
  });
});
