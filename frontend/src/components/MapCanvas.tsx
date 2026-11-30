import { useEffect, useState } from "react";
import {
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
  ZoomControl,
  useMap,
  useMapEvents
} from "react-leaflet";
import { money, type Point, type Vehicle } from "../types";

type Props = {
  pickup?: Point | null;
  delivery?: Point | null;
  driver?: { lat: number; lng: number } | null;
  vehicles?: Vehicle[];
  selectedVehicleId?: string;
  onSelectVehicle?: (id: string) => void;
  onPick?: (lat: number, lng: number) => void;
};

function MapEvents({ pickup, delivery, driver, onPick }: Props) {
  const map = useMap();
  useMapEvents({ click: (e) => onPick?.(e.latlng.lat, e.latlng.lng) });
  useEffect(() => {
    const points = [pickup, delivery, driver ? { lat: driver.lat, lng: driver.lng, address: "" } : null]
      .filter(Boolean)
      .map((p) => [p!.lat, p!.lng] as [number, number]);
    if (points.length > 1) map.fitBounds(points, { padding: [46, 46], maxZoom: 15, animate: false });
    else if (points[0]) map.setView(points[0], 13, { animate: false });
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, pickup, delivery, driver]);
  return null;
}

export function MapCanvas(props: Props) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="map-canvas live-map" aria-label="Bản đồ bãi xe và điểm giao nhận">
      <MapContainer center={[10.7769, 106.7009]} zoom={12} zoomControl={false}>
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          eventHandlers={{ tileerror: () => setFailed(true) }}
        />
        <ZoomControl position="bottomright" />
        <MapEvents {...props} />
        {props.vehicles?.map((v) => {
          const isSelected = v.id === props.selectedVehicleId;
          return (
            <CircleMarker
              key={v.id}
              center={[Number(v.pickupLat), Number(v.pickupLng)]}
              radius={isSelected ? 10 : 7}
              pathOptions={{
                color: isSelected ? "#04593d" : "#0a7885",
                fillColor: isSelected ? "#067652" : "#ffffff",
                fillOpacity: 0.92,
                weight: isSelected ? 3 : 2
              }}
              eventHandlers={{
                click: () => props.onSelectVehicle?.(v.id)
              }}
            >
              <Tooltip direction="top">
                {v.brand} {v.model} · {money(v.dailyRate)}/ngày
              </Tooltip>
            </CircleMarker>
          );
        })}
        {props.pickup && (
          <CircleMarker
            center={[props.pickup.lat, props.pickup.lng]}
            radius={9}
            pathOptions={{ color: "#067652", fillColor: "#067652", fillOpacity: 0.85 }}
          >
            <Tooltip permanent direction="top">
              Điểm nhận xe
            </Tooltip>
          </CircleMarker>
        )}
        {props.delivery && (
          <CircleMarker
            center={[props.delivery.lat, props.delivery.lng]}
            radius={9}
            pathOptions={{ color: "#111c17", fillColor: "#111c17", fillOpacity: 0.85 }}
          >
            <Tooltip permanent direction="top">
              Giao xe tận nơi
            </Tooltip>
          </CircleMarker>
        )}
        {props.pickup && props.delivery && (
          <Polyline
            positions={[
              [props.pickup.lat, props.pickup.lng],
              [props.delivery.lat, props.delivery.lng]
            ]}
            pathOptions={{ color: "#067652", dashArray: "7 8", weight: 3 }}
          />
        )}
        {props.driver && (
          <CircleMarker
            center={[props.driver.lat, props.driver.lng]}
            radius={9}
            pathOptions={{ color: "#0a7885", fillColor: "#0a7885", fillOpacity: 0.9 }}
          >
            <Tooltip permanent direction="bottom">
              Vị trí tài xế
            </Tooltip>
          </CircleMarker>
        )}
      </MapContainer>
      {failed && (
        <div className="map-warning" role="status">
          Không tải được bản đồ nền OpenStreetMap. Tọa độ bãi xe vẫn được lưu chính xác.
        </div>
      )}
      {props.pickup && (
        <div className="map-caption">
          <strong>{props.pickup.address}</strong>
          {props.delivery && <span> → Giao đến: {props.delivery.address}</span>}
        </div>
      )}
    </div>
  );
}
