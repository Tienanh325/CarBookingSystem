import { ApiError } from "./api-error";
const EARTH_RADIUS_KM = 6371;

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

export function haversineDistanceKm(from: { lat: number; lng: number }, to: { lat: number; lng: number }) {
  const latDistance = toRadians(to.lat - from.lat);
  const lngDistance = toRadians(to.lng - from.lng);

  const a =
    Math.sin(latDistance / 2) * Math.sin(latDistance / 2) +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(lngDistance / 2) *
      Math.sin(lngDistance / 2);

  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function normalizeVietnameseText(input: string) {
  return input
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .replaceAll("Đ", "D")
    .toLowerCase()
    .replaceAll(/[^a-z0-9\s]/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

const KNOWN_PLACES: { keywords: string[]; lat: number; lng: number }[] = [
  // TP. Hồ Chí Minh - địa danh & quận/huyện
  { keywords: ["tan son nhat", "san bay tsn", "tsn"], lat: 10.8188, lng: 106.6519 },
  { keywords: ["landmark 81", "vinhomes central park"], lat: 10.7952, lng: 106.7218 },
  { keywords: ["bitexco", "nguyen hue", "ben thanh", "le thanh ton"], lat: 10.7731, lng: 106.703 },
  { keywords: ["phu my hung"], lat: 10.7294, lng: 106.7219 },
  { keywords: ["quan 1", "q 1", "q1"], lat: 10.7757, lng: 106.7004 },
  { keywords: ["quan 2", "q 2", "q2", "thao dien", "thu thiem"], lat: 10.7872, lng: 106.7498 },
  { keywords: ["quan 3", "q 3", "q3"], lat: 10.7844, lng: 106.6844 },
  { keywords: ["quan 4", "q 4", "q4"], lat: 10.7578, lng: 106.7013 },
  { keywords: ["quan 5", "q 5", "q5"], lat: 10.754, lng: 106.6634 },
  { keywords: ["quan 6", "q 6", "q6"], lat: 10.7481, lng: 106.6352 },
  { keywords: ["quan 7", "q 7", "q7", "nguyen huu tho"], lat: 10.734, lng: 106.7218 },
  { keywords: ["quan 8", "q 8", "q8"], lat: 10.7241, lng: 106.6286 },
  { keywords: ["quan 9", "q 9", "q9"], lat: 10.8428, lng: 106.8287 },
  { keywords: ["quan 10", "q 10", "q10"], lat: 10.7746, lng: 106.6679 },
  { keywords: ["quan 11", "q 11", "q11"], lat: 10.7629, lng: 106.6501 },
  { keywords: ["quan 12", "q 12", "q12"], lat: 10.8672, lng: 106.6413 },
  { keywords: ["binh thanh"], lat: 10.8106, lng: 106.7091 },
  { keywords: ["tan binh"], lat: 10.8015, lng: 106.6526 },
  { keywords: ["phu nhuan"], lat: 10.7992, lng: 106.6803 },
  { keywords: ["go vap"], lat: 10.8387, lng: 106.6653 },
  { keywords: ["binh tan"], lat: 10.7652, lng: 106.6038 },
  { keywords: ["tan phu"], lat: 10.7901, lng: 106.6282 },
  { keywords: ["thu duc"], lat: 10.8512, lng: 106.7537 },
  { keywords: ["nha be"], lat: 10.6952, lng: 106.7315 },
  { keywords: ["binh chanh"], lat: 10.7201, lng: 106.5637 },
  { keywords: ["hoc mon"], lat: 10.8869, lng: 106.5924 },
  { keywords: ["cu chi"], lat: 10.9733, lng: 106.4932 },
  // Hà Nội
  { keywords: ["noi bai"], lat: 21.2187, lng: 105.8042 },
  { keywords: ["hoan kiem"], lat: 21.0285, lng: 105.8542 },
  { keywords: ["ba dinh"], lat: 21.0338, lng: 105.8141 },
  { keywords: ["dong da"], lat: 21.0181, lng: 105.8292 },
  { keywords: ["cau giay"], lat: 21.0362, lng: 105.7906 },
  { keywords: ["tay ho"], lat: 21.0695, lng: 105.8235 },
  { keywords: ["thanh xuan"], lat: 20.9954, lng: 105.8077 },
  { keywords: ["ha dong"], lat: 20.9719, lng: 105.7775 },
  { keywords: ["long bien"], lat: 21.0446, lng: 105.8935 },
  { keywords: ["ha noi", "hanoi"], lat: 21.0285, lng: 105.8542 },
  // Tỉnh thành khác
  { keywords: ["hai chau", "da nang"], lat: 16.0544, lng: 108.2022 },
  { keywords: ["son tra"], lat: 16.0933, lng: 108.2485 },
  { keywords: ["hoi an"], lat: 15.8801, lng: 108.338 },
  { keywords: ["cam ranh"], lat: 11.9982, lng: 109.2194 },
  { keywords: ["nha trang"], lat: 12.2388, lng: 109.1967 },
  { keywords: ["phu quoc", "duong dong"], lat: 10.2899, lng: 103.984 },
  { keywords: ["di an"], lat: 10.9068, lng: 106.7694 },
  { keywords: ["thuan an"], lat: 10.9351, lng: 106.7024 },
  { keywords: ["binh duong", "thu dau mot"], lat: 10.9804, lng: 106.6519 },
  { keywords: ["bien hoa", "dong nai"], lat: 10.9574, lng: 106.8427 },
  { keywords: ["vung tau"], lat: 10.346, lng: 107.0843 },
  { keywords: ["can tho"], lat: 10.0452, lng: 105.7469 },
  { keywords: ["da lat"], lat: 11.9404, lng: 108.4583 },
  { keywords: ["tp hcm", "ho chi minh", "hcm", "sai gon", "saigon"], lat: 10.7769, lng: 106.7009 }
];

export function resolvePointFromAddress(
  address: string,
  fallback: { lat: number; lng: number } = { lat: 10.7769, lng: 106.7009 }
): { lat: number; lng: number; matched: boolean } {
  const normalized = normalizeVietnameseText(address);
  if (!normalized) return { ...fallback, matched: false };

  for (const place of KNOWN_PLACES) {
    if (place.keywords.some((kw) => ` ${normalized} `.includes(` ${kw} `))) {
      return { lat: place.lat, lng: place.lng, matched: true };
    }
  }
  return { ...fallback, matched: false };
}

export function deliveryPoint(point: { address: string; lat?: number; lng?: number }) {
  if (point.lat !== undefined || point.lng !== undefined) {
    if (
      typeof point.lat !== "number" ||
      typeof point.lng !== "number" ||
      !Number.isFinite(point.lat) ||
      !Number.isFinite(point.lng) ||
      Math.abs(point.lat) > 90 ||
      Math.abs(point.lng) > 180
    ) {
      throw new ApiError(
        422,
        "DELIVERY_COORDINATES_INVALID",
        "Vui lòng nhập đầy đủ vĩ độ và kinh độ hợp lệ."
      );
    }
    return { lat: point.lat, lng: point.lng, precise: true };
  }
  const resolved = resolvePointFromAddress(point.address);
  if (!resolved.matched)
    throw new ApiError(
      422,
      "DELIVERY_LOCATION_UNRESOLVED",
      "Chưa xác định được địa chỉ. Vui lòng nhập tọa độ của điểm này."
    );
  return { ...resolved, precise: false };
}

export function calculateTwoPointDeliveryDistanceKm(
  origin: { address: string; lat?: number; lng?: number },
  destination: { address: string; lat?: number; lng?: number }
): number {
  const resolvedOrigin = deliveryPoint(origin);
  const resolvedDest = deliveryPoint(destination);

  const sameCoords = resolvedOrigin.lat === resolvedDest.lat && resolvedOrigin.lng === resolvedDest.lng;

  if (sameCoords) {
    if (resolvedOrigin.precise && resolvedDest.precise) return 0;
    throw new ApiError(
      422,
      "DELIVERY_LOCATION_AMBIGUOUS",
      "Hai địa chỉ cùng khu vực. Vui lòng nhập tọa độ để tính phí giao xe."
    );
  }

  // An explicit estimate, not a measured road route. Never invent distance from address text.
  return Number((haversineDistanceKm(resolvedOrigin, resolvedDest) * 1.2).toFixed(2));
}
