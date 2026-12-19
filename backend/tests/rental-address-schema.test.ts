import { describe, expect, it } from "vitest";
import { createRentalSchema, estimateRentalSchema } from "../src/modules/rentals/rental.schemas";
import { calculateTwoPointDeliveryDistanceKm, resolvePointFromAddress } from "../src/utils/geo";

const pickupAt = new Date(Date.now() + 86_400_000).toISOString();
const returnAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
const vehicleId = "11111111-1111-4111-8111-111111111111";

describe("Direct address rental schemas and 2-point km delivery calculation", () => {
  it.each([10, 11, 12])("does not confuse district %s with district 1", (district) => {
    const point = resolvePointFromAddress(`Quận ${district}, TP.HCM`);
    expect(point.matched).toBe(true);
    expect(point).not.toEqual(resolvePointFromAddress("Quận 1, TP.HCM"));
    expect(point).toEqual(resolvePointFromAddress(`Q${district}, TP.HCM`));
  });
  it("rejects unknown, ambiguous and incomplete locations instead of generating distance", () => {
    expect(() =>
      calculateTwoPointDeliveryDistanceKm({ address: "unknown street" }, { address: "unknown destination" })
    ).toThrow(/Chưa xác định/);
    expect(() =>
      calculateTwoPointDeliveryDistanceKm({ address: "1 ABC Quận 7" }, { address: "2 XYZ Quận 7" })
    ).toThrow(/cùng khu vực/);
    for (const coordinates of [
      { lat: 10 },
      { lat: NaN, lng: 106 },
      { lat: 91, lng: 106 },
      { lat: 10, lng: 181 }
    ]) {
      expect(() =>
        calculateTwoPointDeliveryDistanceKm(
          { address: "A", ...coordinates },
          { address: "B", lat: 10, lng: 106 }
        )
      ).toThrow(/kinh độ hợp lệ/);
    }
  });
  it("is symmetric, ignores address spelling with coordinates, and returns zero only for co-located coordinates", () => {
    const a = { address: "A", lat: 10.7769, lng: 106.7009 };
    const b = { address: "B", lat: 10.734, lng: 106.7218 };
    expect(calculateTwoPointDeliveryDistanceKm(a, b)).toBe(calculateTwoPointDeliveryDistanceKm(b, a));
    expect(calculateTwoPointDeliveryDistanceKm(a, b)).toBe(
      calculateTwoPointDeliveryDistanceKm({ ...a, address: "changed" }, b)
    );
    expect(calculateTwoPointDeliveryDistanceKm(a, { ...a, address: "other label" })).toBe(0);
  });
  it("accepts estimateRentalSchema with deliveryOriginPoint and deliveryPoint without coordinates", () => {
    const parsed = estimateRentalSchema.safeParse({
      vehicleId,
      pickupAt,
      returnAt,
      rentalMode: "SELF_DRIVE",
      pickupMethod: "DELIVERY",
      deliveryOriginPoint: { address: "72 Lê Thánh Tôn, Quận 1, TP. Hồ Chí Minh" },
      deliveryPoint: { address: "Sân bay Tân Sơn Nhất, Quận Tân Bình, TP. Hồ Chí Minh" }
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts createRentalSchema with DELIVERY and plain 2 addresses without coordinates", () => {
    const parsed = createRentalSchema.safeParse({
      vehicleId,
      pickupAt,
      returnAt,
      rentalMode: "SELF_DRIVE",
      pickupMethod: "DELIVERY",
      deliveryOriginPoint: { address: "72 Lê Thánh Tôn, Quận 1, TP. Hồ Chí Minh" },
      deliveryPoint: { address: "19 Nguyễn Hữu Thọ, Quận 7, TP. Hồ Chí Minh" },
      paymentMethod: "VIETQR"
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts createRentalSchema with deliveryAddress shorthand", () => {
    const parsed = createRentalSchema.safeParse({
      vehicleId,
      pickupAt,
      returnAt,
      rentalMode: "SELF_DRIVE",
      pickupMethod: "DELIVERY",
      deliveryAddress: "123 Lê Lợi, Quận 1, TP. Hồ Chí Minh",
      paymentMethod: "WALLET"
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects createRentalSchema DELIVERY when delivery address is missing", () => {
    const parsed = createRentalSchema.safeParse({
      vehicleId,
      pickupAt,
      returnAt,
      rentalMode: "SELF_DRIVE",
      pickupMethod: "DELIVERY",
      paymentMethod: "WALLET"
    });
    expect(parsed.success).toBe(false);
  });

  it("accepts DRIVER_ONLY booking with plain pickup address and customer vehicle info", () => {
    const parsed = createRentalSchema.safeParse({
      pickupAt,
      returnAt,
      rentalMode: "DRIVER_ONLY",
      pickupMethod: "DELIVERY",
      deliveryPoint: { address: "Landmark 81, Bình Thạnh, TP. Hồ Chí Minh" },
      privateDriverPackage: "HOURLY",
      customerVehicleInfo: {
        transmission: "AUTO",
        modelName: "Mercedes E300",
        licensePlate: "51K-889.99"
      },
      paymentMethod: "VIETQR"
    });
    expect(parsed.success).toBe(true);
  });

  it("computes positive km distance between two distinct Vietnamese addresses", () => {
    const q1 = resolvePointFromAddress("72 Lê Thánh Tôn, Quận 1, TP.HCM");
    const tsn = resolvePointFromAddress("Sân bay Tân Sơn Nhất, Tân Bình, TP.HCM");
    expect(q1.matched).toBe(true);
    expect(tsn.matched).toBe(true);

    const km = calculateTwoPointDeliveryDistanceKm(
      { address: "72 Lê Thánh Tôn, Quận 1, TP.HCM" },
      { address: "Sân bay Tân Sơn Nhất, Tân Bình, TP.HCM" }
    );
    expect(km).toBeGreaterThan(4);
    expect(km).toBeLessThan(15);
  });

  it("computes km distance from explicit coordinates when both points specify lat/lng", () => {
    const km = calculateTwoPointDeliveryDistanceKm(
      { address: "Bãi xe Quận 1", lat: 10.7769, lng: 106.7009 },
      { address: "Điểm giao Quận 7", lat: 10.734, lng: 106.7218 }
    );
    expect(km).toBeGreaterThan(5);
    expect(km).toBeLessThan(8);
  });

  it("returns 0 km when origin and destination are identical", () => {
    const km = calculateTwoPointDeliveryDistanceKm(
      { address: "72 Lê Thánh Tôn, Quận 1", lat: 10.7769, lng: 106.7009 },
      { address: "72 Lê Thánh Tôn, Quận 1", lat: 10.7769, lng: 106.7009 }
    );
    expect(km).toBe(0);
  });
});
it("requires a known location for delivery and private driver estimates", () => {
  for (const rentalMode of ["DRIVER_ONLY", "SELF_DRIVE"]) {
    const base = {
      rentalMode,
      vehicleId: "550e8400-e29b-41d4-a716-446655440000",
      pickupMethod: "DELIVERY",
      pickupAt: "2027-01-01T00:00:00Z",
      returnAt: "2027-01-01T03:00:00Z"
    };
    expect(estimateRentalSchema.safeParse(base).success).toBe(false);
    for (const deliveryPoint of [{ address: "Địa chỉ xyz không rõ" }, { address: "Hà Nội", lat: 21 }]) {
      expect(estimateRentalSchema.safeParse({ ...base, deliveryPoint }).success).toBe(false);
    }
    expect(
      estimateRentalSchema.safeParse({ ...base, deliveryPoint: { address: "Bãi xe xyz", lat: 21, lng: 105 } })
        .success
    ).toBe(true);
  }
});
