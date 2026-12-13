type VehiclePhotoInput = {
  brand?: string | null;
  model?: string | null;
  fuelType?: string | null;
  transmission?: string | null;
  seats?: number | null;
  vehicleType?: { category?: string | null; code?: string | null; name?: string | null } | null;
  images?: { imageUrl?: string | null }[] | null;
};

const MODEL_PHOTO_RULES: { keywords: string[]; path: string }[] = [
  { keywords: ["vf 8", "vf8"], path: "/vehicles/vinfast-vf8.jpg" },
  { keywords: ["vf 5", "vf5"], path: "/vehicles/vinfast-vf5.jpg" },
  { keywords: ["vf 9", "vf9"], path: "/vehicles/vinfast-vf9.jpg" },
  { keywords: ["innova"], path: "/vehicles/toyota-innova-cross.jpg" },
  { keywords: ["santa fe", "santafe"], path: "/vehicles/hyundai-santafe.jpg" },
  { keywords: ["cx-5", "cx5"], path: "/vehicles/mazda-cx5.jpg" },
  { keywords: ["sh 160", "sh160", "sh 150", "sh 125", "honda sh"], path: "/vehicles/honda-sh160i.jpg" },
  { keywords: ["evo 200", "evo200", "klara"], path: "/vehicles/vinfast-evo200.jpg" },
  { keywords: ["city"], path: "/vehicles/honda-city.jpg" },
  { keywords: ["ranger"], path: "/vehicles/ford-ranger.jpg" },
  { keywords: ["carnival"], path: "/vehicles/kia-carnival.jpg" },
  { keywords: ["xpander"], path: "/vehicles/mitsubishi-xpander.jpg" },
  { keywords: ["c200", "mercedes"], path: "/vehicles/mercedes-c200.jpg" },
  { keywords: ["corolla cross"], path: "/vehicles/toyota-corolla-cross.jpg" },
  { keywords: ["vios"], path: "/vehicles/toyota-vios.jpg" },
  { keywords: ["feliz"], path: "/vehicles/vinfast-feliz.jpg" },
  { keywords: ["nvx", "aerox"], path: "/vehicles/yamaha-nvx155.jpg" },
  { keywords: ["cb500"], path: "/vehicles/honda-cb500x.jpg" }
];

export function matchModelPhoto(vehicle?: VehiclePhotoInput | null): string {
  if (!vehicle) return "/vehicles/mercedes-c200.jpg";
  const text = `${vehicle.brand ?? ""} ${vehicle.model ?? ""}`.toLowerCase();
  for (const rule of MODEL_PHOTO_RULES) {
    if (rule.keywords.some((kw) => text.includes(kw))) {
      return rule.path;
    }
  }

  const isMotorbike =
    vehicle.vehicleType?.category === "MOTORBIKE" ||
    vehicle.vehicleType?.code?.toUpperCase().startsWith("MOTO") ||
    (vehicle.seats ?? 4) <= 2;

  if (isMotorbike) {
    if (vehicle.fuelType === "ELECTRIC") return "/vehicles/vinfast-feliz.jpg";
    if (vehicle.transmission === "MANUAL") return "/vehicles/honda-cb500x.jpg";
    return "/vehicles/honda-sh160i.jpg";
  }

  if (vehicle.fuelType === "ELECTRIC") return "/vehicles/vinfast-vf8.jpg";
  if ((vehicle.seats ?? 5) >= 7) return "/vehicles/kia-carnival.jpg";
  return "/vehicles/mercedes-c200.jpg";
}

function isPlaceholderUrl(url?: string | null): boolean {
  if (!url || !url.trim()) return true;
  return url.includes("placehold.co");
}

export function resolveVehicleImage(vehicle?: VehiclePhotoInput | null): string {
  const first = vehicle?.images?.[0]?.imageUrl;
  if (first && !isPlaceholderUrl(first)) return first;
  return matchModelPhoto(vehicle);
}

export function resolveVehicleGallery(vehicle?: VehiclePhotoInput | null): string[] {
  const uploaded = (vehicle?.images ?? [])
    .map((img) => img.imageUrl ?? "")
    .filter((url) => url && !isPlaceholderUrl(url));
  const primary = resolveVehicleImage(vehicle);
  if (uploaded.length === 0) return [primary];
  return uploaded.includes(primary) ? uploaded : [primary, ...uploaded];
}
