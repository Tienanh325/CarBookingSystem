import { Car, ExternalLink, MapPin, ShieldCheck, User } from "lucide-react";
import { useParams } from "react-router-dom";
import { Brand } from "../components/Brand";
import { Feedback } from "../components/LiveUI";
import { MapCanvas } from "../components/MapCanvas";
import { StatusBadge, statusTone } from "../components/StatusBadge";
import { useResource } from "../services/live";
import { labels } from "../types";

type SharedRental = {
  rentalId: string;
  bookingCode: string;
  status: string;
  pickupAddress: string;
  returnAddress: string;
  vehicleType: string;
  vehicleName: string;
  plateNumber: string;
  driver: { fullName: string } | null;
  latestLocation: { lat: string; lng: string; recordedAt: string } | null;
  updatedAt: string;
  expiresAt: string;
};

export function SharedRidePage() {
  const { token } = useParams();
  const resource = useResource<SharedRental>(token ? `/safety/share/${encodeURIComponent(token)}` : null);
  const rental = resource.data;
  const driverCoords = rental?.latestLocation
    ? { lat: Number(rental.latestLocation.lat), lng: Number(rental.latestLocation.lng) }
    : null;

  return (
    <main className="shared-ride-page">
      <div style={{ justifySelf: "center" }}>
        <Brand showTag />
      </div>
      <section className="shared-ride-card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className="metric-icon metric-green">
              <ShieldCheck size={20} />
            </span>
            <div>
              <span className="eyebrow">Chia sẻ an toàn trực tuyến</span>
              <h1 style={{ fontSize: 20, fontWeight: 800 }}>Theo dõi hành trình thuê xe</h1>
            </div>
          </div>
          {rental && (
            <StatusBadge tone={statusTone(rental.status)}>
              {labels[rental.status] ?? rental.status}
            </StatusBadge>
          )}
        </div>

        <Feedback error={resource.error} loading={resource.loading} />
        {rental && (
          <>
            <div className="quote-breakdown">
              <div className="quote-breakdown-row">
                <span>Mã đơn thuê</span>
                <strong className="mono">{rental.bookingCode}</strong>
              </div>
              <div className="quote-breakdown-row">
                <span>
                  <Car size={13} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
                  Phương tiện
                </span>
                <strong>
                  {rental.vehicleType} · {rental.vehicleName} (
                  <span className="mono">{rental.plateNumber}</span>)
                </strong>
              </div>
              <div className="quote-breakdown-row">
                <span>
                  <User size={13} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
                  Hình thức
                </span>
                <strong>{rental.driver?.fullName ? `Có tài xế: ${rental.driver.fullName}` : "Tự lái"}</strong>
              </div>
              <div className="quote-breakdown-row">
                <span>
                  <MapPin size={13} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
                  Nhận xe
                </span>
                <strong>{rental.pickupAddress}</strong>
              </div>
              <div className="quote-breakdown-row">
                <span>
                  <MapPin size={13} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
                  Trả xe
                </span>
                <strong>{rental.returnAddress}</strong>
              </div>
            </div>

            {driverCoords && (
              <>
                <div
                  style={{
                    height: 220,
                    borderRadius: 12,
                    overflow: "hidden",
                    border: "1px solid var(--line)"
                  }}
                >
                  <MapCanvas driver={driverCoords} />
                </div>
                <a
                  className="secondary-button"
                  href={`https://www.google.com/maps?q=${driverCoords.lat},${driverCoords.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={16} /> Mở vị trí gần nhất trên Google Maps
                </a>
              </>
            )}

            <small className="muted-copy">
              Cập nhật lúc {new Date(rental.updatedAt).toLocaleString("vi-VN")} · Link hết hạn{" "}
              {new Date(rental.expiresAt).toLocaleString("vi-VN")}
            </small>
          </>
        )}
      </section>
    </main>
  );
}
