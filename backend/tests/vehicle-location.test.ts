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
