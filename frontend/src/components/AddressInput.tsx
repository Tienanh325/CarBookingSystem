import { MapPin } from "lucide-react";
import type { Point } from "../types";

export function AddressInput({
  label,
  value,
  onChange,
  placeholder = "Nhập số nhà, tên đường, phường/xã, quận/huyện",
  required = true,
  allowCoordinates = false
}: {
  label?: string;
  value: Point | null;
  onChange: (point: Point | null) => void;
  placeholder?: string;
  required?: boolean;
  allowCoordinates?: boolean;
}) {
  const address = value?.address ?? "";

  return (
    <div className="address-autocomplete">
      <label>
        {label ? <span>{label}</span> : null}
        <span className="address-input-wrap">
          <MapPin size={16} />
          <input
            type="text"
            value={address}
            required={required}
            minLength={3}
            maxLength={191}
            placeholder={placeholder}
            onChange={(event) => {
              const next = event.target.value;
              if (!next.trim() && !required) {
                onChange(null);
                return;
              }
              onChange({ address: next });
            }}
          />
        </span>
      </label>
      {allowCoordinates && (
        <details className="mt-1 text-[11px] text-on-surface-variant">
          <summary className="cursor-pointer select-none hover:text-on-surface">
            Nhập tọa độ chính xác (tùy chọn)
            {typeof value?.lat === "number" && typeof value?.lng === "number"
              ? ` · ${value.lat.toFixed(4)}, ${value.lng.toFixed(4)}`
              : ""}
          </summary>
          <div className="grid grid-cols-2 gap-2 mt-1.5">
            <label className="flex flex-col gap-0.5">
              <span>Vĩ độ (Lat)</span>
              <input
                type="number"
                step="any"
                min={-90}
                max={90}
                placeholder="10.7769"
                value={value?.lat ?? ""}
                onChange={(event) => {
                  const raw = event.target.value;
                  onChange({
                    address,
                    lat: raw === "" ? undefined : Number(raw),
                    lng: value?.lng
                  });
                }}
                className="px-2 py-1 rounded-lg bg-surface-container-low text-on-surface text-xs"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span>Kinh độ (Lng)</span>
              <input
                type="number"
                step="any"
                min={-180}
                max={180}
                placeholder="106.7009"
                value={value?.lng ?? ""}
                onChange={(event) => {
                  const raw = event.target.value;
                  onChange({
                    address,
                    lat: value?.lat,
                    lng: raw === "" ? undefined : Number(raw)
                  });
                }}
                className="px-2 py-1 rounded-lg bg-surface-container-low text-on-surface text-xs"
              />
            </label>
          </div>
        </details>
      )}
    </div>
  );
}
