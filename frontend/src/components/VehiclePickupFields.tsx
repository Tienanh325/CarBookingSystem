import { useState } from "react";
import { currentPosition } from "../services/currentPosition";

type Pickup = { pickupAddress?: string; pickupLat?: number | string; pickupLng?: number | string };

export function pickupPayload(data: FormData) {
  return {
    pickupAddress: String(data.get("pickupAddress") ?? "").trim(),
    pickupLat: Number(data.get("pickupLat") || NaN),
    pickupLng: Number(data.get("pickupLng") || NaN)
  };
}

export function VehiclePickupFields({
  vehicle,
  disabled = false
}: {
  vehicle?: Pickup | null;
  disabled?: boolean;
}) {
  const [address, setAddress] = useState(vehicle?.pickupAddress ?? "");
  const [lat, setLat] = useState(String(vehicle?.pickupLat ?? ""));
  const [lng, setLng] = useState(String(vehicle?.pickupLng ?? ""));
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  async function locate() {
    setLocating(true);
    setError("");
    try {
      const point = await currentPosition();
      setLat(point.lat.toFixed(7));
      setLng(point.lng.toFixed(7));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLocating(false);
    }
  }
  return (
    <fieldset className="min-w-0 space-y-3" disabled={disabled}>
      <label>
        Địa chỉ bãi nhận xe
        <input
          name="pickupAddress"
          ref={(input) => input?.setCustomValidity(locating ? "Vui lòng chờ định vị hoàn tất." : "")}
          required
          minLength={5}
          maxLength={191}
          value={address}
          onBeforeInput={(e) => {
            if (locating) e.preventDefault();
          }}
          onChange={(e) => {
            if (locating) return;
            if (address.trim() !== e.target.value.trim()) {
              setLat("");
              setLng("");
              setError("");
            }
            setAddress(e.target.value);
          }}
          placeholder="Số nhà, đường, phường/xã, tỉnh/thành"
        />
      </label>
      <p className="text-xs text-slate-600">
        Nhập tọa độ bãi xe hoặc lấy vị trí khi đang ở bãi. Khi đổi địa chỉ, hãy xác định lại tọa độ để tính
        phí giao xe.
      </p>
      <button
        type="button"
        className="secondary-button"
        disabled={locating || address.trim().length < 5}
        onClick={() => void locate()}
      >
        {locating ? "Đang định vị…" : "Lấy vị trí tại bãi xe"}
      </button>
      {error && (
        <p className="error-line" role="alert">
          {error} Bạn có thể nhập tọa độ bên dưới.
        </p>
      )}
      <div className="coordinate-fields">
        <label>
          Vĩ độ
          <input
            name="pickupLat"
            type="number"
            required
            step="any"
            min={-90}
            max={90}
            value={lat}
            readOnly={locating}
            onChange={(e) => {
              setLat(e.target.value);
              setError("");
            }}
          />
        </label>
        <label>
          Kinh độ
          <input
            name="pickupLng"
            type="number"
            required
            step="any"
            min={-180}
            max={180}
            value={lng}
            readOnly={locating}
            onChange={(e) => {
              setLng(e.target.value);
              setError("");
            }}
          />
        </label>
      </div>
    </fieldset>
  );
}
