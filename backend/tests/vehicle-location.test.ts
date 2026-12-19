import { createVehicleSchema, updateVehicleSchema } from "../src/modules/owners/owner.schemas";
import { createAdminVehicleSchema } from "../src/modules/admin/admin.schemas";
import { deliveryPoint } from "../src/utils/geo";
import { describe, expect, it } from "vitest";
import { buildLocationKeywords, normalizeLocationText } from "../src/modules/vehicles/vehicle-location";

describe("vehicle location normalization and keyword matching", () => {
  it("normalizes Vietnamese accents, parentheticals, and đ", () => {
    expect(normalizeLocationText("Hà Nội (Sân bay Nội Bài & Hoàn Kiếm)")).toBe("ha noi");
    expect(normalizeLocationText("Đà Nẵng & Hội An")).toBe("da nang hoi an");
  });

  it("expands major hub aliases cleanly", () => {
    expect(buildLocationKeywords("TP. Hồ Chí Minh")).toContain("TP.HCM");
    expect(buildLocationKeywords("Ha Noi")).toContain("Hà Nội");
    expect(buildLocationKeywords("Đà Nẵng")).toContain("Đà Nẵng");
    expect(buildLocationKeywords("Nha Trang")).toContain("Nha Trang");
    expect(buildLocationKeywords("Phú Quốc")).toContain("Phú Quốc");
  });

  it("keeps unknown regions exact so unsupported locations return empty sets", () => {
    expect(buildLocationKeywords("Cần Thơ")).toEqual(["Cần Thơ"]);
  });
});

describe("vehicle pickup data", () => {
  const vehicle = {
    vehicleTypeId: "a33d9611-07b5-4cb2-a1e4-139f5646ddae",
    brand: "Toyota",
    model: "Vios",
    plateNumber: "TEST-01",
    hourlyRate: 150000,
    dailyRate: 750000,
    pickupAddress: "Cầu Giấy, Hà Nội"
  };
  const point = { pickupLat: 21.033, pickupLng: 105.791 };
  for (const [role, schema] of [
    ["owner", createVehicleSchema],
    ["admin", createAdminVehicleSchema]
  ] as const) {
    it(role + " requires complete coordinates and preserves the actual depot", () => {
      expect(schema.safeParse(vehicle).success).toBe(false);
      expect(schema.safeParse({ ...vehicle, pickupLat: 10 }).success).toBe(false);
      expect(schema.safeParse({ ...vehicle, ...point, pickupLng: 181 }).success).toBe(false);
      expect(schema.parse({ ...vehicle, ...point })).toMatchObject(point);
    });
  }
  it("does not inject creation defaults into a price change or accept stale coordinates", () => {
    expect(updateVehicleSchema.parse({ dailyRate: 500000 })).toEqual({ dailyRate: 500000 });
    expect(updateVehicleSchema.safeParse({ pickupAddress: vehicle.pickupAddress }).success).toBe(false);
    expect(updateVehicleSchema.safeParse({ pickupLng: 105 }).success).toBe(false);
    expect(updateVehicleSchema.parse({ ...point, supportsDelivery: false })).toEqual({
      ...point,
      supportsDelivery: false
    });
  });
  it("does not assign an unrelated location to unknown or incomplete pickup and return points", () => {
    expect(() => deliveryPoint({ address: "Địa chỉ xyz không rõ" })).toThrow();
    expect(() => deliveryPoint({ address: "Hà Nội", lat: 21 })).toThrow();
    expect(deliveryPoint({ address: "Đà Nẵng" }).lat).not.toEqual(deliveryPoint({ address: "Hà Nội" }).lat);
    expect(deliveryPoint({ address: "Địa chỉ xyz", lat: 21, lng: 105 })).toMatchObject({ lat: 21, lng: 105 });
  });
});
