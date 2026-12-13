const COMBINING_MARKS_RE = /[\u0300-\u036f]/g;

export const POPULAR_HUB_CITIES = [
  { label: "TP. Hồ Chí Minh", lat: 10.7769, lng: 106.7009 },
  { label: "Hà Nội", lat: 21.0285, lng: 105.8542 },
  { label: "Đà Nẵng", lat: 16.0544, lng: 108.2022 },
  { label: "Nha Trang", lat: 12.2388, lng: 109.1967 },
  { label: "Phú Quốc", lat: 10.2055, lng: 103.9635 }
] as const;

export function cleanLocationLabel(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeLocationText(value: string): string {
  return cleanLocationLabel(value)
    .normalize("NFD")
    .replace(COMBINING_MARKS_RE, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const REGION_MATCHERS: { triggers: string[]; addressHints: string[] }[] = [
  {
    triggers: ["ho chi minh", "tp hcm", "tphcm", "hcm", "sai gon", "saigon"],
    addressHints: [
      "tp hcm",
      "tphcm",
      "ho chi minh",
      "tan son nhat",
      "thu duc",
      "quan 1",
      "quan 3",
      "quan 7",
      "binh thanh",
      "phu nhuan",
      "tan binh"
    ]
  },
  {
    triggers: ["ha noi", "hanoi", "hn", "noi bai"],
    addressHints: ["ha noi", "noi bai", "hoan kiem", "cau giay", "tay ho", "nam tu liem", "long bien"]
  },
  {
    triggers: ["da nang", "danang", "hoi an"],
    addressHints: ["da nang", "hai chau", "son tra", "ngu hanh son", "thanh khe"]
  },
  {
    triggers: ["nha trang", "cam ranh", "khanh hoa"],
    addressHints: ["nha trang", "cam ranh", "khanh hoa", "vinh hai", "loc tho"]
  },
  {
    triggers: ["phu quoc", "kien giang"],
    addressHints: ["phu quoc", "duong dong", "an thoi", "bai truong"]
  }
];

export function matchesVehicleLocation(pickupAddress?: string | null, queryAddress?: string | null): boolean {
  const q = normalizeLocationText(queryAddress ?? "");
  if (!q || q === "tat ca" || q === "tat ca khu vuc" || q === "toan quoc") {
    return true;
  }

  const addr = normalizeLocationText(pickupAddress ?? "");
  if (!addr) return false;

  for (const region of REGION_MATCHERS) {
    if (region.triggers.some((trigger) => q === trigger || q.includes(trigger))) {
      return region.addressHints.some((hint) => addr.includes(hint));
    }
  }

  return addr.includes(q);
}
