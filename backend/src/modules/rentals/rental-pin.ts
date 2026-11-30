import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env";

export function rentalStartPin(rentalId: string) {
  const digest = createHmac("sha256", env.rentalPinSecret).update(rentalId).digest();
  return String(digest.readUInt32BE(0) % 10_000).padStart(4, "0");
}

export function verifyRentalPin(rentalId: string, candidate: string) {
  const expected = Buffer.from(rentalStartPin(rentalId), "utf8");
  const actual = Buffer.from(candidate.trim(), "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
