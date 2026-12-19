import { describe, it, expect, vi } from "vitest";
import { uploadEvidence, verifyEvidence, inspectionPhotos, checkFile } from "../src/integrations/evidence";
import {
  checkInPayloadSchema,
  checkOutPayloadSchema,
  confirmCheckInSchema
} from "../src/modules/rentals/rental.schemas";
import { addVehicleDocumentSchema } from "../src/modules/owners/owner.schemas";
vi.mock("../src/integrations/object-storage.service", () => ({
  putEvidence: vi.fn(),
  storageReference: (key: string) => "s3://test/" + key
}));
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  "base64"
);
describe("handover evidence", () => {
  it("requires evidence on both steps and four digits when starting", () => {
    for (const schema of [checkInPayloadSchema, checkOutPayloadSchema]) {
      for (const photos of [undefined, [], [{ fileUrl: "https://example.org/1.png" }]])
        expect(schema.safeParse({ odometerKm: 0, fuelLevelPct: 0, photos }).success).toBe(false);
    }
    for (const pin of [undefined, "123", "abcd", "12345"])
      expect(confirmCheckInSchema.safeParse({ pin }).success).toBe(false);
    expect(confirmCheckInSchema.safeParse({ pin: "0012" }).success).toBe(true);
  });
  it("binds a stored image to actor, stage and rental", async () => {
    const image = { ...(await uploadEvidence("rentals/a/CHECK_IN/u", png, "image/png")), angle: "FRONT" };
    expect(inspectionPhotos("a", "u", "CHECK_IN", [image])[0].objectKey).toBe(image.key);
    for (const [id, user, stage] of [
      ["a", "u", "CHECK_OUT"],
      ["b", "u", "CHECK_IN"],
      ["a", "v", "CHECK_IN"]
    ] as const)
      expect(() => inspectionPhotos(id, user, stage, [image])).toThrow();
    expect(() => inspectionPhotos("a", "u", "CHECK_IN", [image, image])).toThrow();
    expect(() => verifyEvidence("rentals/a/CHECK_IN/u", { ...image, size: 123 })).toThrow();
    const now = vi.spyOn(Date, "now").mockReturnValue(image.expires + 1);
    try {
      expect(() => verifyEvidence("rentals/a/CHECK_IN/u", image)).toThrow();
    } finally {
      now.mockRestore();
    }
  });
  it("rejects mislabeled and oversized files and PDF inspection photos", () => {
    const pdf = Buffer.from("%PDF-1.4\nexample\n%%EOF");
    expect(() => checkFile(pdf, "application/pdf", true)).not.toThrow();
    expect(() => checkFile(pdf, "application/pdf", false)).toThrow();
    expect(() => checkFile(png, "image/jpeg", false)).toThrow();
    expect(() => checkFile(Buffer.alloc(5242881), "image/png", false)).toThrow();
  });
  it("requires valid expiry for insurance and inspection", async () => {
    const upload = await uploadEvidence("vehicles/a/u/INSURANCE", png, "image/png");
    for (const type of ["INSPECTION", "INSURANCE"]) {
      for (const expiresAt of [undefined, new Date(0)])
        expect(addVehicleDocumentSchema.safeParse({ type, expiresAt, upload }).success).toBe(false);
      expect(
        addVehicleDocumentSchema.safeParse({ type, expiresAt: new Date(Date.now() + 86400000), upload })
          .success
      ).toBe(true);
    }
    expect(addVehicleDocumentSchema.safeParse({ type: "VEHICLE_REGISTRATION", upload }).success).toBe(true);
  });
});
