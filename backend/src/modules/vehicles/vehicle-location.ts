const COMBINING_MARKS_RE = /[\u0300-\u036f]/g;

export function normalizeLocationText(value: string): string {
  return value
    .replace(/\([^)]*\)/g, " ")
    .normalize("NFD")
    .replace(COMBINING_MARKS_RE, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const REGION_ALIAS_GROUPS: { triggers: string[]; keywords: string[] }[] = [
  {
    triggers: ["ho chi minh", "tp hcm", "tphcm", "hcm", "sai gon", "saigon"],
    keywords: ["TP.HCM", "Hồ Chí Minh", "Tân Sơn Nhất", "Thủ Đức"]
  },
  {
    triggers: ["ha noi", "hanoi", "hn", "noi bai"],
    keywords: ["Hà Nội", "Nội Bài", "Hoàn Kiếm", "Cầu Giấy", "Tây Hồ"]
  },
  {
    triggers: ["da nang", "danang", "hoi an"],
    keywords: ["Đà Nẵng", "Hải Châu", "Sơn Trà"]
  },
  {
    triggers: ["nha trang", "cam ranh", "khanh hoa"],
    keywords: ["Nha Trang", "Cam Ranh"]
  },
  {
    triggers: ["phu quoc", "kien giang"],
    keywords: ["Phú Quốc", "Dương Đông"]
  }
];

export function buildLocationKeywords(rawLocation: string): string[] {
  const cleanedRaw = rawLocation.replace(/\([^)]*\)/g, " ").trim();
  const normalized = normalizeLocationText(rawLocation);
  if (!normalized) return [];

  for (const group of REGION_ALIAS_GROUPS) {
    if (group.triggers.some((t) => normalized === t || normalized.includes(t))) {
      return group.keywords;
    }
  }

  return cleanedRaw ? [cleanedRaw] : [normalized];
}
