import { useState } from "react";
import {
  Bike,
  Building2,
  CalendarClock,
  Car,
  Check,
  Fuel,
  Gauge,
  MapPin,
  ShieldCheck,
  Star,
  Truck,
  Users,
  Zap
} from "lucide-react";
import { resolveVehicleImage } from "../services/vehicleMedia";
import { date, labels, money, type Vehicle } from "../types";
import { Modal } from "./LiveUI";

export function VehicleThumbnail({ vehicle, height = 168 }: { vehicle: Vehicle; height?: number }) {
  const [imgFailed, setImgFailed] = useState(false);
  const imgUrl = resolveVehicleImage(vehicle);
  const isEv = vehicle.fuelType === "ELECTRIC";
  const isMotorbike = vehicle.vehicleType?.category === "MOTORBIKE";

  return (
    <div className="vehicle-thumb-wrap" style={{ height }}>
      {imgUrl && !imgFailed ? (
        <img
          src={imgUrl}
          alt={`${vehicle.brand} ${vehicle.model}`}
          className="vehicle-thumb-img"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <div className={`vehicle-thumb-fallback ${isEv ? "ev" : ""}`}>
          {isMotorbike ? <Bike size={34} /> : isEv ? <Zap size={34} /> : <Car size={34} />}
          <strong style={{ fontSize: 13 }}>
            {vehicle.brand} {vehicle.model}
          </strong>
          <span className="plate-pill">{vehicle.plateNumber}</span>
        </div>
      )}
      <div className="vehicle-thumb-badges">
        <span className={`vehicle-source-badge ${vehicle.ownershipType === "PLATFORM" ? "platform" : ""}`}>
          {vehicle.ownershipType === "PLATFORM" ? "Đội xe GoRent" : "Đối tác P2P"}
        </span>
        <span className="vehicle-rating-pill">
          <Star size={11} fill="currentColor" /> {Number(vehicle.ratingAvg).toFixed(1)} (
          {vehicle.totalRentals})
        </span>
      </div>
    </div>
  );
}

export function VehicleDetailModal({
  vehicle,
  selected,
  onSelect,
  close
}: {
  vehicle: Vehicle;
  selected: boolean;
  onSelect: () => void;
  close: () => void;
}) {
  const [detailTab, setDetailTab] = useState<"specs" | "procedure" | "policy">("specs");

  return (
    <Modal title={`${vehicle.brand} ${vehicle.model} (${vehicle.year})`} close={close}>
      <div style={{ display: "grid", gap: 16 }}>
        <VehicleThumbnail vehicle={vehicle} height={210} />

        <div className="filter-pills" role="tablist" aria-label="Chi tiết xe">
          <button
            type="button"
            className={`filter-chip ${detailTab === "specs" ? "active" : ""}`}
            onClick={() => setDetailTab("specs")}
          >
            Thông số & Tiện ích
          </button>
          <button
            type="button"
            className={`filter-chip ${detailTab === "procedure" ? "active" : ""}`}
            onClick={() => setDetailTab("procedure")}
          >
            Thủ tục & Thế chấp
          </button>
          <button
            type="button"
            className={`filter-chip ${detailTab === "policy" ? "active" : ""}`}
            onClick={() => setDetailTab("policy")}
          >
            Biểu phí & Phụ trội
          </button>
        </div>

        {detailTab === "specs" && (
          <div style={{ display: "grid", gap: 14 }}>
            <div className="vehicle-specs-row">
              <span className="spec-chip">
                <Users size={13} /> {vehicle.seats} chỗ
              </span>
              <span className="spec-chip">{labels[vehicle.transmission] ?? vehicle.transmission}</span>
              <span className="spec-chip">
                <Fuel size={13} /> {labels[vehicle.fuelType] ?? vehicle.fuelType}
              </span>
              <span className="spec-chip">
                <Gauge size={13} />{" "}
                {vehicle.dailyKmLimit ? `${vehicle.dailyKmLimit} km/ngày` : "Không giới hạn km"}
              </span>
              <span className="spec-chip">
                <ShieldCheck size={13} /> Cọc {money(vehicle.securityDepositAmount)}
              </span>
              {vehicle.supportsDelivery && (
                <span className="spec-chip">
                  <Truck size={13} /> Giao tận nơi ({money(vehicle.deliveryFeePerKm)}/km)
                </span>
              )}
            </div>

            {vehicle.description && (
              <p style={{ fontSize: 13.5, color: "var(--ink-secondary)", lineHeight: 1.55 }}>
                {vehicle.description}
              </p>
            )}

            {Array.isArray(vehicle.features) && vehicle.features.length > 0 && (
              <div style={{ display: "grid", gap: 6 }}>
                <strong style={{ fontSize: 13, color: "var(--ink)" }}>Trang bị & Tính năng nổi bật</strong>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {vehicle.features.map((feat) => (
                    <span
                      key={feat}
                      className="spec-chip"
                      style={{ background: "var(--brand-soft)", borderColor: "var(--brand-border)" }}
                    >
                      <Check size={12} /> {feat}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {vehicle.busyIntervals && vehicle.busyIntervals.length > 0 && (
              <div className="surface-card" style={{ padding: 12 }}>
                <strong style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
                  <CalendarClock size={15} /> Các khung giờ đã có lịch đặt/bảo dưỡng
                </strong>
                <div style={{ display: "grid", gap: 4, marginTop: 8 }}>
                  {vehicle.busyIntervals.slice(0, 5).map((slot, idx) => (
                    <small key={idx} style={{ color: "var(--muted)", fontSize: 12 }}>
                      • {date(slot.startAt)} → {date(slot.endAt)} ({slot.source})
                    </small>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {detailTab === "procedure" && (
          <div style={{ display: "grid", gap: 12 }}>
            <div className="quote-breakdown">
              <div className="quote-breakdown-row">
                <span>Giấy tờ tùy thân</span>
                <strong>CCCD gắn chip / Hộ chiếu còn hạn</strong>
              </div>
              <div className="quote-breakdown-row">
                <span>Yêu cầu GPLX (nếu tự lái)</span>
                <strong style={{ color: "var(--brand-strong)" }}>
                  Hạng {vehicle.vehicleType?.requiredLicenseClass ?? "B1"} trở lên
                </strong>
              </div>
              <div className="quote-breakdown-row">
                <span>Tài sản thế chấp (Cọc hoàn lại)</span>
                <strong>{money(vehicle.securityDepositAmount)} (hoặc xe máy chính chủ)</strong>
              </div>
              <div className="quote-breakdown-row">
                <span>Chủ sở hữu xe</span>
                <strong>
                  <Building2 size={13} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
                  {vehicle.ownershipType === "PLATFORM"
                    ? "Đội xe GoRent (Duyệt tự động)"
                    : (vehicle.owner?.businessName ?? vehicle.owner?.user?.fullName ?? "Đối tác GoRent")}
                </strong>
              </div>
              <div className="quote-breakdown-row">
                <span>Bãi nhận xe trực tiếp</span>
                <strong>
                  <MapPin size={13} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
                  {vehicle.pickupAddress}
                </strong>
              </div>
            </div>
            <div className="surface-card" style={{ padding: 12, background: "var(--surface-subtle)" }}>
              <small style={{ color: "var(--muted)", lineHeight: 1.5, display: "block" }}>
                💡 <strong>Lưu ý:</strong> Tiền cọc thế chấp sẽ được hệ thống hoàn trả 100% về Ví GoRent ngay
                sau khi hai bên ký biên bản bàn giao trả xe (Check-out) không phát sinh sự cố.
              </small>
            </div>
          </div>
        )}

        {detailTab === "policy" && (
          <div style={{ display: "grid", gap: 12 }}>
            <div className="quote-breakdown">
              <div className="quote-breakdown-row">
                <span>Đơn giá theo ngày</span>
                <strong>{money(vehicle.dailyRate)}/ngày</strong>
              </div>
              <div className="quote-breakdown-row">
                <span>Đơn giá theo giờ</span>
                <strong>{money(vehicle.hourlyRate)}/giờ</strong>
              </div>
              <div className="quote-breakdown-row">
                <span>Hạn mức quãng đường</span>
                <strong>{vehicle.dailyKmLimit ? `${vehicle.dailyKmLimit} km/ngày` : "Không giới hạn"}</strong>
              </div>
              <div className="quote-breakdown-row">
                <span>Phụ phí vượt giới hạn km</span>
                <strong>{money(vehicle.overageFeePerKm)}/km</strong>
              </div>
              <div className="quote-breakdown-row">
                <span>Phí trả xe quá giờ</span>
                <strong>{money(vehicle.lateFeePerHour)}/giờ</strong>
              </div>
              <div className="quote-breakdown-row">
                <span>Phí giao nhận tận nơi</span>
                <strong>
                  {vehicle.supportsDelivery ? `${money(vehicle.deliveryFeePerKm)}/km` : "Chỉ nhận tại bãi"}
                </strong>
              </div>
              <div className="quote-breakdown-row">
                <span>Hóa đơn VAT & Thuế</span>
                <strong>Xuất VAT điện tử 10% theo quy định</strong>
              </div>
            </div>
          </div>
        )}

        <div className="dual-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              onSelect();
              close();
            }}
          >
            <Check size={16} /> {selected ? "Đang chọn xe này" : "Chọn thuê xe này"}
          </button>
          <button type="button" className="secondary-button" onClick={close}>
            Đóng
          </button>
        </div>
      </div>
    </Modal>
  );
}
