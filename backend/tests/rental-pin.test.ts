import { describe, expect, it } from "vitest";
import { rentalStartPin, verifyRentalPin } from "../src/modules/rentals/rental-pin";

describe("rental handover PIN", () => {
  it("is deterministic, four digits, and rental-specific", () => {
    const pin = rentalStartPin("550e8400-e29b-41d4-a716-446655440000");
    expect(pin).toMatch(/^\d{4}$/);
    expect(rentalStartPin("550e8400-e29b-41d4-a716-446655440000")).toBe(pin);
    expect(rentalStartPin("550e8400-e29b-41d4-a716-446655440001")).not.toBe(pin);
  });

  it("rejects an incorrect PIN", () => {
    const rentalId = "550e8400-e29b-41d4-a716-446655440000";
    const valid = rentalStartPin(rentalId);
    const wrong = valid === "9999" ? "0000" : "9999";
    expect(verifyRentalPin(rentalId, valid)).toBe(true);
    expect(verifyRentalPin(rentalId, wrong)).toBe(false);
  });
});
