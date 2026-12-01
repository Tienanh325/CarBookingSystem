import { useParams } from "react-router-dom";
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
    <main className="min-h-screen bg-surface py-10 px-6 flex flex-col items-center gap-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-sm">
          <span className="material-symbols-outlined text-secondary-fixed text-[22px]">directions_car</span>
        </div>
        <span className="font-title-lg text-title-lg tracking-tight text-on-surface">
          GoRent<span className="text-secondary font-bold ml-1">Prestige</span>
        </span>
      </div>

      <section className="max-w-2xl w-full bg-surface-container-lowest rounded-3xl p-7 shadow-xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]">verified_user</span>
            </div>
            <div>
              <span className="eyebrow">Chia sẻ an toàn trực tuyến</span>
              <h1 className="font-headline-sm text-headline-sm text-on-surface font-bold">
                Theo dõi hành trình thuê xe
              </h1>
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
            <div className="p-4 rounded-2xl bg-surface-container-low space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Mã đơn thuê</span>
                <strong className="mono text-on-surface">{rental.bookingCode}</strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-on-surface-variant">Phương tiện</span>
                <strong className="text-right text-on-surface">
                  {rental.vehicleType} · {rental.vehicleName} (
                  <span className="mono">{rental.plateNumber}</span>)
                </strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-on-surface-variant">Hình thức</span>
                <strong className="text-on-surface">
                  {rental.driver?.fullName ? `Tài xế: ${rental.driver.fullName}` : "Tự lái"}
                </strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-on-surface-variant">Nhận xe</span>
                <strong className="text-right text-on-surface">{rental.pickupAddress}</strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-on-surface-variant">Trả xe</span>
                <strong className="text-right text-on-surface">{rental.returnAddress}</strong>
              </div>
            </div>

            {driverCoords && (
              <div className="space-y-2">
                <div className="h-[300px] rounded-2xl overflow-hidden shadow-inner">
                  <MapCanvas driver={driverCoords} />
                </div>
                <p className="text-xs text-on-surface-variant">
                  Cập nhật vị trí GPS gần nhất:{" "}
                  {new Date(rental.latestLocation!.recordedAt).toLocaleString("vi-VN")}
                </p>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
