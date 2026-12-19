type VehiclePhotoInput = {
  brand?: string | null;
  model?: string | null;
  fuelType?: string | null;
  transmission?: string | null;
  seats?: number | null;
  vehicleType?: { category?: string | null; code?: string | null; name?: string | null } | null;
  images?: { imageUrl?: string | null }[] | null;
};

function isPlaceholderUrl(url?: string | null): boolean {
  if (!url || !url.trim()) return true;
  return url.includes("placehold.co");
}

export function resolveVehicleImage(vehicle?: VehiclePhotoInput | null): string {
  return resolveVehicleGallery(vehicle)[0];
}
export function resolveVehicleGallery(vehicle?: VehiclePhotoInput | null): string[] {
  const photos = (vehicle?.images ?? [])
    .map((img) => img.imageUrl?.trim() ?? "")
    .filter((url) => !isPlaceholderUrl(url));
  return photos.length ? photos : ["/vehicles/no-photo.svg"];
}
