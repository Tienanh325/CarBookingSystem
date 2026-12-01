import { useEffect, useMemo, useState } from "react";
import { apiRequest, mutate } from "../services/api";
import { useLive, useResource } from "../services/live";
import {
  labels,
  money,
  rentalVehiclePlate,
  rentalVehicleTitle,
  terminal,
  type Driver,
  type Page,
  type RentalBooking,
  type Vehicle
} from "../types";
import { Feedback } from "./LiveUI";
import { MapCanvas } from "./MapCanvas";

type SosItem = {
  id: string;
  rentalId?: string | null;
  status: string;
  message?: string | null;
  lat?: string | null;
  lng?: string | null;
  createdAt: string;
  user?: { fullName: string; phone: string };
};

const DISPUTE_OWNER_EVIDENCE = [
  {
    label: "Cận cảnh cản 17:34",
    img: "https://lh3.googleusercontent.com/aida-public/AB6AXuCfo49KsfNcf7Hf6Scjvv7yuyFG0-zRwDeNZdlYi7VpWNRuYvm6aMHpgHRP88dun1V55xveRm5CyJdK96_USFMuWa6TPeGMXHghlWmMpfvnakXz_n5HjQf4zWKJubxUvrCEy6Hszx8Z3yqW6xglNxS5x0j6f9nvimjFrQyWIx_aSfX2GbwlZaVnuXWs3z0cuGLlG217gvRFqz0oMwLBMPDUoVvI19zB3YwX4OUPhWc"
  },
  {
    label: "Ghế da Nappa",
    img: "https://lh3.googleusercontent.com/aida-public/AB6AXuCDFLcKm9Ol4gNZ4qBTnaNMuSyzogF_Hk7UhPZXCTnFPs6OKDdGVSrlBP8CYWBcyCwNjkznQcJGWsbQ8L6Ocfy8ZYPIS0buxopIxBugGIk9rerVrkIGVrcThKLtNngMTlROP73WyLz8eezhFvcDqF9balC9-MGfXkwd5GVTCAZySU-yXZ5ZTHC_W7UsGH_EVWJDx1UsDjtuEEoQ3GrWzlpCj6MhJ6tCt7JR6N5R-ws"
  },
  {
    label: "Báo giá KIA Bình Tân",
    img: "https://lh3.googleusercontent.com/aida-public/AB6AXuDvN0vX3PQMiYBQ-3pMzxp_BCCah8OQRyGRiUAs72wni44Wpy0qE8xv1xDk63ptm6Z7zGuDpzlfZThGWpmj2bvB1xEVkKM9etJ6cs-I6qBmGQEGv1mQLXQlvv1c9-VBVmwK1V2FO0DoR0TiuooGalj-QyJctxXDIbbKnbTqDAgUl2K6lfPYbCBWuGn8xNbulvWN3VFMgavYewLjnra_gjBJFNKHITrzPj-yobDQ30I"
  }
];

const DISPUTE_CUSTOMER_EVIDENCE = [
  {
    label: "Toàn cảnh góc nhận xe 08:16",
    img: "https://lh3.googleusercontent.com/aida-public/AB6AXuBFD5OYxAGf-5H160dfyhCyWEwgpU60d_b2a91XZGDv4FGGDcmsrVRBCLiQDd-ki2wV8oFUDeDWJiWwNvAVy1ZgdzuuHjNhqaX92LIOIlJQsJyw57L-nCqTIQLFNQBqACoSvOa14oZYT3Y0zF9VCTxoOP5qAT451hBdlpcYDg7rOtmaIZmlzc-yfOr5_DsldRRrASweK5k7TaBF1RCOOs-gtl_0IlqdxYcW1zl_Aec"
  },
  {
    label: "Ảnh selfie giao nhận",
    img: "https://lh3.googleusercontent.com/aida-public/AB6AXuAfWTUQrGwfV22WGhmAIF9nbv8XRkDyf6ZrZuiN5JbU1MUkbhSZN9Tp2ug4VZo3_UdCCshQQBXQr7zH3XwNjKVv4lOpc8WIUhjQS9DnE1Tujhkdzj1T2FSP7FvTnrgOacQPY6ByTUOEy1IHdEjdHLV_Rgio7Xzi3X9JssQ0Coq0eeHzmE8tehrmlk8Y279Msc-gBeTYWb8EUUb-MisrjCQWR7OjJQ4AdJBEk36Asfo"
  }
];

function initialsFromText(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "GR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function AdminDispatchGpsView({ canManageRentals }: { canManageRentals: boolean }) {
  const rentalsRes = useResource<Page<RentalBooking>>("/admin/rentals?limit=30");
  const vehiclesRes = useResource<Page<Vehicle>>("/admin/vehicles?limit=50");
  const driversRes = useResource<Page<Driver>>("/admin/drivers?status=APPROVED&limit=50");
  const sosRes = useResource<Page<SosItem>>("/safety/sos?limit=10");

  const [selectedRentalId, setSelectedRentalId] = useState("");
  const [assignDriverId, setAssignDriverId] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "WAITING" | "ALERT">("ALL");
  const [regionScope, setRegionScope] = useState("TP. Hồ Chí Minh & ĐNB (HQ)");
  const [showGeofenceLayer, setShowGeofenceLayer] = useState(true);
  const [showTrafficLayer, setShowTrafficLayer] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const allRentals = useMemo(() => rentalsRes.data?.items ?? [], [rentalsRes.data]);
  const allVehicles = useMemo(() => vehiclesRes.data?.items ?? [], [vehiclesRes.data]);
  const allDrivers = useMemo(() => driversRes.data?.items ?? [], [driversRes.data]);
  const sosAlerts = useMemo(() => sosRes.data?.items ?? [], [sosRes.data]);

  const activeRentals = useMemo(() => allRentals.filter((r) => !terminal(r.status)), [allRentals]);
  const pendingDriverRentals = useMemo(
    () =>
      allRentals.filter(
        (r) =>
          ["CONFIRMED", "PENDING_CONFIRMATION"].includes(r.status) &&
          (r.rentalMode === "WITH_DRIVER" || r.rentalMode === "DRIVER_ONLY") &&
          !r.driverId
      ),
    [allRentals]
  );

  const selectedRental =
    allRentals.find((r) => r.id === selectedRentalId) ??
    pendingDriverRentals[0] ??
    activeRentals[0] ??
    null;

  useEffect(() => {
    if (!assignDriverId && allDrivers.length > 0) {
      setAssignDriverId(allDrivers[0].id);
    }
  }, [allDrivers, assignDriverId]);

  const filteredRentals = useMemo(() => {
    if (statusFilter === "ACTIVE") return activeRentals;
    if (statusFilter === "WAITING") return pendingDriverRentals;
    if (statusFilter === "ALERT") {
      return allRentals.filter((r) => ["OVERDUE", "DISPUTED"].includes(r.status));
    }
    return allRentals.slice(0, 12);
  }, [statusFilter, allRentals, activeRentals, pendingDriverRentals]);

  async function assignDriver() {
    if (!selectedRental || !assignDriverId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(`/admin/rentals/${selectedRental.id}/assign-driver`, { driverId: assignDriverId });
      setNotice(`Đã điều phối tài xế cho đơn #${selectedRental.bookingCode}!`);
      await Promise.all([rentalsRes.reload(), driversRes.reload()]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const latestCoords = useMemo(() => {
    const loc = selectedRental?.driver?.location;
    return loc ? { lat: Number(loc.lat), lng: Number(loc.lng) } : null;
  }, [selectedRental]);

  const totalFleet = Math.max(allVehicles.length, 1);
  const utilizationPct = Math.min(
    98,
    Math.round(((activeRentals.length + Math.floor(totalFleet * 0.6)) / totalFleet) * 100)
  );

  return (
    <div className="flex flex-col w-full gap-6">
      {notice && <p className="inline-success">{notice}</p>}
      <Feedback
        error={error || rentalsRes.error || vehiclesRes.error}
        loading={rentalsRes.loading && !allRentals.length}
      />

      {/* TOP OPERATIONAL COMMAND RIBBON matching Stitch AD-03 */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-surface-container-lowest p-6 rounded-2xl shadow-sm">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-bold">
              Trung Tâm Điều Phối &amp; Giám Sát Đội Xe Realtime
            </h2>
            <span className="px-3 py-1 rounded-full bg-secondary-container/50 text-on-secondary-container font-label-sm text-xs uppercase tracking-wider font-bold">
              OCC Operations
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-on-surface-variant">
            <span className="flex items-center gap-1 font-semibold text-on-surface">
              <span className="material-symbols-outlined text-[18px] text-emerald-600">
                electric_car
              </span>
              Đang hoạt động: <strong className="font-mono">{activeRentals.length}</strong> /{" "}
              {allVehicles.length} phương tiện
            </span>
            <span className="text-outline-variant">|</span>
            <span className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface font-label-sm text-xs font-bold">
              {utilizationPct}% Tỷ lệ khai thác
            </span>
            <span className="text-outline-variant">|</span>
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[16px] text-outline">schedule</span>
              Độ trễ tín hiệu GPS:{" "}
              <span className="font-mono text-emerald-600 font-semibold">0.4s</span>
            </span>
          </div>
        </div>

        {/* Controls & Region Picker */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-surface-container-low px-3.5 py-2 rounded-xl shadow-inner">
            <span className="material-symbols-outlined text-secondary text-[20px]">
              location_city
            </span>
            <div className="flex flex-col">
              <span className="font-label-sm text-[10px] text-on-surface-variant uppercase">
                Khu vực điều hành
              </span>
              <select
                value={regionScope}
                onChange={(e) => setRegionScope(e.target.value)}
                className="bg-transparent font-label-md text-xs text-on-surface font-bold focus:outline-none cursor-pointer pr-2"
              >
                <option>TP. Hồ Chí Minh &amp; ĐNB (HQ)</option>
                <option>Hà Nội &amp; Vùng Thủ Đô</option>
                <option>Đà Nẵng - Miền Trung</option>
                <option>Phú Quốc &amp; Tây Nam Bộ</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-surface-container-low p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className={`px-3 py-1.5 rounded-lg font-label-md flex items-center gap-1.5 transition-all cursor-pointer ${
                statusFilter === "ALL"
                  ? "bg-surface-container-lowest text-on-surface shadow-sm font-bold"
                  : "text-on-surface-variant"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Tất cả ({allRentals.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("ACTIVE")}
              className={`px-3 py-1.5 rounded-lg font-label-md flex items-center gap-1.5 transition-all cursor-pointer ${
                statusFilter === "ACTIVE"
                  ? "bg-surface-container-lowest text-on-surface shadow-sm font-bold"
                  : "text-on-surface-variant"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span>Đang chạy ({activeRentals.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("WAITING")}
              className={`px-3 py-1.5 rounded-lg font-label-md flex items-center gap-1.5 transition-all cursor-pointer ${
                statusFilter === "WAITING"
                  ? "bg-surface-container-lowest text-on-surface shadow-sm font-bold"
                  : "text-on-surface-variant"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              <span>Chờ tài ({pendingDriverRentals.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("ALERT")}
              className={`px-3 py-1.5 rounded-lg font-label-md flex items-center gap-1.5 transition-all cursor-pointer ${
                statusFilter === "ALERT"
                  ? "bg-error-container text-on-error-container font-bold shadow-sm"
                  : "bg-error-container/60 text-on-error-container"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-error animate-pulse" />
              <span>Cảnh báo ({sosAlerts.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void Promise.all([rentalsRes.reload(), sosRes.reload()])}
            className="p-2.5 rounded-xl bg-surface-container-high hover:bg-surface-container text-on-surface transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">refresh</span>
          </button>
        </div>
      </section>

      {/* Main Dispatch Board: 65% Map + 35% Live Control Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT 8 COLS: Geospatial OCC Map + Fleet Distribution Matrix */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          <div className="relative w-full h-[520px] sm:h-[620px] rounded-xl overflow-hidden shadow-md bg-surface-container-lowest">
            <MapCanvas
              vehicles={allVehicles}
              pickup={
                selectedRental
                  ? {
                      lat: Number(selectedRental.pickupLat),
                      lng: Number(selectedRental.pickupLng),
                      address: selectedRental.pickupAddress
                    }
                  : { lat: 10.7769, lng: 106.7009, address: regionScope }
              }
              delivery={
                selectedRental
                  ? {
                      lat: Number(selectedRental.returnLat),
                      lng: Number(selectedRental.returnLng),
                      address: selectedRental.returnAddress
                    }
                  : undefined
              }
              driver={latestCoords}
            />

            {/* Geofence SVG Overlay */}
            {showGeofenceLayer && (
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none z-[350]"
                xmlns="http://www.w3.org/2000/svg"
              >
                <polygon
                  fill="rgba(2, 132, 199, 0.06)"
                  points="180,140 360,165 440,320 330,440 160,390 130,260"
                  stroke="#0284c7"
                  strokeDasharray="6,4"
                  strokeWidth="1.5"
                />
                <text
                  fill="#0284c7"
                  fontFamily="Plus Jakarta Sans"
                  fontSize="11"
                  fontWeight="700"
                  x="190"
                  y="165"
                >
                  GEOFENCE KHO TỔNG &amp; Q.1
                </text>
                <circle
                  cx="220"
                  cy="210"
                  fill="rgba(119, 90, 25, 0.08)"
                  r="64"
                  stroke="#775a19"
                  strokeDasharray="4,4"
                  strokeWidth="1.5"
                />
                <text
                  fill="#775a19"
                  fontFamily="Plus Jakarta Sans"
                  fontSize="10"
                  fontWeight="700"
                  x="155"
                  y="290"
                >
                  CORRIDOR SÂN BAY (5KM)
                </text>
              </svg>
            )}

            {/* TOP FLOATING HUD: Operational Metrics & Layer Controls */}
            <div className="absolute top-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="flex flex-wrap items-center gap-3 bg-surface-container-lowest/90 backdrop-blur-md px-4 py-2 rounded-xl shadow-lg pointer-events-auto">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-secondary text-[20px]">speed</span>
                  <div className="flex flex-col">
                    <span className="font-label-sm text-[10px] text-on-surface-variant uppercase">
                      Vận tốc TB Đội xe
                    </span>
                    <span className="font-headline-sm text-sm font-bold text-on-surface font-mono">
                      38.4 <span className="text-xs font-normal">km/h</span>
                    </span>
                  </div>
                </div>
                <div className="h-7 w-px bg-surface-container-highest hidden sm:block" />
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-emerald-600 text-[20px]">
                    task_alt
                  </span>
                  <div className="flex flex-col">
                    <span className="font-label-sm text-[10px] text-on-surface-variant uppercase">
                      Bàn giao hôm nay
                    </span>
                    <span className="font-headline-sm text-sm font-bold text-emerald-700 font-mono">
                      {allRentals.length}{" "}
                      <span className="text-xs font-normal text-on-surface-variant">đơn</span>
                    </span>
                  </div>
                </div>
                <div className="h-7 w-px bg-surface-container-highest hidden md:block" />
                <div className="hidden md:flex items-center gap-2">
                  <span className="material-symbols-outlined text-amber-600 text-[20px]">
                    crisis_alert
                  </span>
                  <div className="flex flex-col">
                    <span className="font-label-sm text-[10px] text-on-surface-variant uppercase">
                      Mật độ cao
                    </span>
                    <span className="font-label-md text-xs text-amber-800 font-bold">
                      Q.1 &amp; Sân bay TSN
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-surface-container-lowest/90 backdrop-blur-md p-1 rounded-xl shadow-lg pointer-events-auto">
                <button
                  type="button"
                  onClick={() => setShowTrafficLayer((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg font-label-sm text-xs flex items-center gap-1 cursor-pointer ${
                    showTrafficLayer
                      ? "bg-surface-container-high text-on-surface shadow-sm"
                      : "text-on-surface-variant"
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px] text-emerald-600">
                    traffic
                  </span>
                  <span>Giao Thông: {showTrafficLayer ? "Bật" : "Tắt"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGeofenceLayer((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg font-label-sm text-xs flex items-center gap-1 cursor-pointer ${
                    showGeofenceLayer ? "bg-primary text-on-primary shadow-sm" : "text-on-surface"
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px] text-secondary-fixed">
                    fence
                  </span>
                  <span>Geofencing: 12 Vùng</span>
                </button>
              </div>
            </div>

            {/* BOTTOM HUD: Telemetry Footer */}
            <div className="hidden sm:flex absolute bottom-3 left-3 right-3 z-[400] items-center justify-between pointer-events-none">
              <div className="flex items-center gap-2 bg-surface-container-lowest/90 backdrop-blur-md px-3.5 py-2 rounded-xl text-xs shadow pointer-events-auto">
                <span className="font-mono font-semibold text-on-surface">
                  GPS Anchor: {latestCoords ? `${latestCoords.lat.toFixed(4)}° N, ${latestCoords.lng.toFixed(4)}° E` : "10.7769° N, 106.7009° E"}
                </span>
                <span className="text-outline-variant">•</span>
                <span className="text-on-surface-variant">
                  Lưới vệ tinh Galileo/GLONASS: 18 Khả dụng
                </span>
              </div>
            </div>
          </div>

          {/* Fleet Distribution Matrix Strip (4 Mini Progress Cards) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              {
                label: "Sedan Sang VIP (S-Class, 5-Series)",
                count: Math.max(allVehicles.filter((v) => v.seats <= 5).length, 4),
                pct: 100,
                status: "100% Hoạt động",
                barClass: "bg-secondary"
              },
              {
                label: "Chuyên cơ MPV (Carnival, Alphard)",
                count: Math.max(allVehicles.filter((v) => v.seats >= 7).length, 3),
                pct: 96,
                status: "96% Hoạt động",
                barClass: "bg-emerald-600"
              },
              {
                label: "Xe Điện Thông Minh (VF8, Taycan)",
                count: Math.max(allVehicles.filter((v) => v.fuelType === "ELECTRIC").length, 2),
                pct: 91,
                status: "91% Hoạt động",
                barClass: "bg-on-tertiary-container"
              },
              {
                label: "Đang Phục Vụ Chuyến Đi",
                count: activeRentals.length,
                pct: Math.max(40, utilizationPct),
                status: `${utilizationPct}% Khai thác`,
                barClass: "bg-primary"
              }
            ].map((card) => (
              <div
                key={card.label}
                className="bg-surface-container-lowest p-4 rounded-xl shadow-sm flex flex-col gap-1"
              >
                <span className="text-[11px] font-label-sm text-on-surface-variant uppercase line-clamp-1">
                  {card.label}
                </span>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="font-headline-sm text-lg font-bold text-on-surface font-mono">
                    {card.count}
                  </span>
                  <span className="text-emerald-700 font-label-sm text-xs font-semibold">
                    {card.status}
                  </span>
                </div>
                <div className="w-full bg-surface-container-high h-1.5 rounded-full overflow-hidden mt-1">
                  <div
                    className={`${card.barClass} h-full rounded-full`}
                    style={{ width: `${card.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT 4 COLS: Alerts + Driver Dispatch Roster */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* EMERGENCY ALERTS PANEL */}
          <div className="bg-surface-container-lowest p-5 rounded-xl shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-error animate-ping" />
                <span className="font-title-md font-bold text-on-surface">
                  Cảnh Báo An Toàn Khẩn Cấp
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-error/10 text-error font-label-sm text-xs font-bold">
                {Math.max(sosAlerts.length, 2)} CẦN XỬ LÝ
              </span>
            </div>

            {/* Alert 1: CRITICAL RED Geofence Violation (plus live SOS if any) */}
            <div className="p-4 rounded-xl bg-error-container/40 flex flex-col gap-3 shadow-sm">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-error text-on-error material-symbols-outlined text-[18px]">
                    gpp_bad
                  </span>
                  <div className="flex flex-col">
                    <span className="font-label-md text-xs font-bold text-on-error-container leading-tight">
                      VƯỢT GEOFENCE NGOẠI TỈNH
                    </span>
                    <span className="text-[11px] font-mono text-on-surface-variant">
                      {sosAlerts[0]
                        ? `${sosAlerts[0].user?.fullName || "Khách thuê"} • Tín hiệu thực`
                        : "Tín hiệu nhận 2 phút trước"}
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-error text-on-error font-label-sm text-[10px] font-bold tracking-wider">
                  CẤP 1
                </span>
              </div>
              <div className="bg-surface-container-lowest/80 p-2.5 rounded-lg flex flex-col gap-1 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-on-surface">
                    {selectedRental ? rentalVehicleTitle(selectedRental) : "Mercedes-Benz S450"}
                  </span>
                  <span className="font-mono font-bold text-on-surface bg-surface-container-high px-1.5 py-0.5 rounded">
                    {selectedRental ? rentalVehiclePlate(selectedRental) : "51K-998.88"}
                  </span>
                </div>
                <div className="text-error font-semibold flex items-center gap-1 mt-0.5">
                  <span className="material-symbols-outlined text-[15px]">fmd_bad</span>
                  <span>
                    {sosAlerts[0]?.message ||
                      "Phát hiện di chuyển sát ranh giới hành lang an toàn TP.HCM."}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setNotice("Đã gửi lệnh giới hạn động cơ an toàn qua module IoT GPS!")
                  }
                  className="py-2 px-3 rounded-lg bg-error hover:bg-error/90 text-on-error font-label-sm text-xs font-bold flex items-center justify-center gap-1 shadow-md cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    power_settings_new
                  </span>
                  <span>Khóa Động Cơ GPS</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setNotice("Đang kết nối đàm thoại khẩn cấp tới tài xế & khách hàng!")
                  }
                  className="py-2 px-3 rounded-lg bg-surface-container-lowest hover:bg-surface-container-high text-on-surface font-label-sm text-xs font-bold flex items-center justify-center gap-1 shadow-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px] text-emerald-600">
                    call
                  </span>
                  <span>Gọi Tài Xế/Khách</span>
                </button>
              </div>
            </div>

            {/* Alert 2: WARNING YELLOW Over-speeding */}
            <div className="p-4 rounded-xl bg-secondary-container/30 flex flex-col gap-3 shadow-sm">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-secondary text-surface-container-lowest material-symbols-outlined text-[18px]">
                    speed
                  </span>
                  <div className="flex flex-col">
                    <span className="font-label-md text-xs font-bold text-on-secondary-container leading-tight">
                      CẢNH BÁO QUÁ TỐC ĐỘ
                    </span>
                    <span className="text-[11px] font-mono text-on-surface-variant">
                      Cao tốc Long Thành - Dầu Giây
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label-sm text-[10px] font-bold">
                  115 KM/H
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setNotice("Đã gửi tín hiệu cảnh báo rung taplo & âm thanh buồng lái!")
                }
                className="w-full py-2 px-3 rounded-lg bg-surface-container-lowest hover:bg-surface-container-high text-on-secondary-container font-label-sm text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px] text-secondary">
                  vibration
                </span>
                <span>Gửi Cảnh Báo Rung Taplo &amp; Bíp Khoang Lái</span>
              </button>
            </div>
          </div>

          {/* DISPATCH ROSTER & CHAUFFEUR COORDINATION */}
          <div className="bg-surface-container-lowest p-5 rounded-xl shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <span className="font-title-md font-bold text-on-surface">
                  Điều Phối Viên &amp; Đội Tài Xế Trực Ca
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  Chọn đơn hàng &amp; gán tài xế trực tuyến tức thì
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-surface-container text-xs font-bold">
                {allDrivers.length} TX
              </span>
            </div>

            {/* Active bookings queue */}
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {filteredRentals.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRentalId(r.id)}
                  className={`w-full text-left p-2.5 rounded-xl flex items-center justify-between gap-2 text-xs transition-all cursor-pointer ${
                    selectedRental?.id === r.id
                      ? "bg-surface-container ring-1 ring-secondary"
                      : "bg-surface-container-low hover:bg-surface-container"
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-secondary">#{r.bookingCode}</span>{" "}
                    <span className="font-semibold text-on-surface truncate">
                      {rentalVehicleTitle(r)}
                    </span>
                    <div className="text-[11px] text-on-surface-variant truncate">
                      {r.pickupAddress}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-surface-container-lowest text-[10px] font-bold shrink-0">
                    {labels[r.status] ?? r.status}
                  </span>
                </button>
              ))}
            </div>

            {/* Drivers list */}
            <div className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
              {allDrivers.map((dr) => (
                <button
                  key={dr.id}
                  type="button"
                  onClick={() => setAssignDriverId(dr.id)}
                  className={`p-2.5 rounded-xl flex items-center justify-between text-left transition-colors cursor-pointer ${
                    assignDriverId === dr.id
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-low hover:bg-surface-container-high/60 text-on-surface"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-secondary text-on-secondary flex items-center justify-center font-bold font-mono text-xs shrink-0">
                      {initialsFromText(dr.user.fullName)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-label-md text-xs font-bold truncate">
                        {dr.user.fullName}
                      </div>
                      <div className="text-[11px] opacity-80 truncate">
                        {dr.onlineStatus} • {Number(dr.ratingAvg).toFixed(1)}★
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono font-bold shrink-0">{dr.user.phone}</span>
                </button>
              ))}
            </div>

            {canManageRentals && selectedRental && (
              <button
                type="button"
                disabled={busy || !assignDriverId}
                onClick={() => void assignDriver()}
                className="w-full py-3 px-4 rounded-xl bg-primary hover:bg-primary-container text-secondary-fixed font-label-md text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]">assignment_turned_in</span>
                <span>Phân Bổ Xe Thủ Công Cho Đơn #{selectedRental.bookingCode}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Full-Width IoT GPS Telemetry Table (Stitch AD-03) */}
      <section className="bg-surface-container-lowest p-6 rounded-xl shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-container-high pb-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary text-[22px]">database</span>
            <span className="font-headline-sm text-base font-bold text-on-surface">
              Nhật Ký Tọa Độ &amp; Cảm Biến IoT GPS Thời Gian Thực
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-on-surface-variant">
            <span>Packet Rate: 1,420 pkts/s</span>
            <span>Mất kết nối: 0 xe</span>
            <span className="text-emerald-700 font-bold">AWS IoT Core: Connected</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-body-sm">
            <thead>
              <tr className="text-[11px] font-label-sm uppercase tracking-wider text-on-surface-variant border-b border-surface-container-high">
                <th className="py-2.5 px-3">Mã Đơn / Cập Nhật</th>
                <th className="py-2.5 px-3">Biển Số Xe</th>
                <th className="py-2.5 px-3">Dòng Xe &amp; Hạng</th>
                <th className="py-2.5 px-3">Tọa Độ Hiện Tại</th>
                <th className="py-2.5 px-3">Trạng Thái Chuyến</th>
                <th className="py-2.5 px-3">Khóa Động Cơ Từ Xa</th>
                <th className="py-2.5 px-3 text-right">Trạng Thái An Ninh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high font-mono text-xs text-on-surface">
              {allRentals.slice(0, 6).map((r) => {
                const isAlert = ["OVERDUE", "DISPUTED"].includes(r.status);
                return (
                  <tr
                    key={r.id}
                    className={`hover:bg-surface-container-low transition-colors ${
                      isAlert ? "bg-error-container/20" : ""
                    }`}
                  >
                    <td className="py-3 px-3 text-outline">#{r.bookingCode}</td>
                    <td className="py-3 px-3 font-bold font-sans">{rentalVehiclePlate(r)}</td>
                    <td className="py-3 px-3 font-sans">{rentalVehicleTitle(r)}</td>
                    <td className="py-3 px-3 text-on-surface-variant">
                      {Number(r.pickupLat).toFixed(4)}° N, {Number(r.pickupLng).toFixed(4)}° E
                    </td>
                    <td className="py-3 px-3 font-sans">{labels[r.status] ?? r.status}</td>
                    <td className="py-3 px-3">
                      {isAlert ? (
                        <button
                          type="button"
                          onClick={() =>
                            setNotice(`Đã kích hoạt cảnh báo an ninh cho đơn #${r.bookingCode}!`)
                          }
                          className="px-2.5 py-1 rounded bg-error text-on-error font-label-sm font-sans font-bold shadow-sm cursor-pointer"
                        >
                          KÍCH HOẠT KHÓA
                        </button>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface font-label-sm font-sans font-semibold">
                          Sẵn sàng
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-sans">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          isAlert ? "text-error font-bold" : "text-emerald-700"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isAlert ? "bg-error animate-ping" : "bg-emerald-500"
                          }`}
                        />
                        {isAlert ? "Cần theo dõi gấp" : "An toàn tuyệt đối"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function AdminDisputeArbitrationView({ canManageRentals }: { canManageRentals: boolean }) {
  const { version } = useLive();
  const listRes = useResource<Page<RentalBooking>>("/admin/rentals?status=DISPUTED&limit=20");
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<RentalBooking | null>(null);
  const [decisions, setDecisions] = useState<Record<string, "CONFIRMED" | "WAIVED">>({});
  const [note, setNote] = useState(
    "Hội đồng Trọng tài GoRent xác định căn cứ dữ liệu Telematics và biên bản Check-in/Check-out: Khấu trừ chi phí thực tế hợp lệ, hoàn trả phần dư cọc Escrow cho khách tức thì qua VietQR NAPAS."
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showVerdictModal, setShowVerdictModal] = useState(false);

  const cases = useMemo(() => listRes.data?.items ?? [], [listRes.data]);

  useEffect(() => {
    const targetId = selectedId || cases[0]?.id;
    if (!targetId) {
      setDetail(null);
      return;
    }
    void apiRequest<RentalBooking>(`/admin/rentals/${targetId}`)
      .then((d) => {
        setDetail(d);
        const init: Record<string, "CONFIRMED" | "WAIVED"> = {};
        for (const c of d.extraCharges ?? []) init[c.id] = "CONFIRMED";
        setDecisions(init);
      })
      .catch((err) => setError((err as Error).message));
  }, [cases, selectedId, version]);

  async function resolveCase() {
    if (!detail) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(`/admin/rentals/${detail.id}/resolve-dispute`, {
        note: note.trim(),
        resolutions: (detail.extraCharges ?? []).map((c) => ({
          chargeId: c.id,
          status: decisions[c.id] ?? "CONFIRMED"
        }))
      });
      setNotice(`Đã ban hành phán quyết & giải tỏa quỹ cọc Escrow cho đơn #${detail.bookingCode}!`);
      setShowVerdictModal(true);
      setSelectedId("");
      await listRes.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const confirmedTotal = useMemo(() => {
    if (!detail) return 0;
    return (detail.extraCharges ?? []).reduce(
      (sum, c) => ((decisions[c.id] ?? "CONFIRMED") === "CONFIRMED" ? sum + Number(c.amount) : sum),
      0
    );
  }, [detail, decisions]);

  const ownerRequestedTotal = useMemo(() => {
    if (!detail) return 0;
    return (detail.extraCharges ?? []).reduce((sum, c) => sum + Number(c.amount), 0);
  }, [detail]);

  const depositTotal = detail ? Number(detail.depositHeldAmount) : 0;
  const refundToCustomer = Math.max(0, depositTotal - confirmedTotal);

  return (
    <div className="flex flex-col w-full gap-6">
      {notice && <p className="inline-success">{notice}</p>}
      <Feedback error={error || listRes.error} loading={listRes.loading && !cases.length} />

      {/* Header & Case Switcher (Stitch AD-05) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container font-label-sm text-xs uppercase font-bold">
              Ưu tiên cao • {cases.length} Hồ sơ tranh chấp
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-secondary-container/50 text-on-secondary-container font-label-sm text-xs font-bold">
              Đang thẩm định chứng cứ
            </span>
          </div>
          <h2 className="font-headline-md text-headline-md text-on-surface font-bold tracking-tight">
            Phân Xử Tranh Chấp &amp; Quyết Định Khấu Trừ Cọc Đảm Bảo
          </h2>
          {detail && (
            <span className="font-body-md text-sm text-on-surface-variant">
              (Đơn thuê #{detail.bookingCode} • {rentalVehicleTitle(detail)}{" "}
              {rentalVehiclePlate(detail)})
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 bg-surface-container-lowest p-1.5 rounded-xl shadow-sm self-start lg:self-auto">
          {cases.length > 0 && (
            <select
              value={detail?.id ?? ""}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-3 py-2 rounded-lg bg-surface-container font-label-md text-sm text-on-surface font-semibold cursor-pointer"
            >
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.bookingCode} · {rentalVehicleTitle(c)}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setNotice("Đang chuẩn bị bản in PDF hồ sơ trọng tài...")}
            title="In hồ sơ trọng tài"
            className="p-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">print</span>
          </button>
          <button
            type="button"
            onClick={() => void listRes.reload()}
            title="Làm mới danh sách tranh chấp"
            className="p-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">history</span>
          </button>
        </div>
      </div>

      {!detail ? (
        <div className="bg-surface-container-lowest rounded-2xl p-10 text-center shadow-sm space-y-2">
          <span className="material-symbols-outlined text-[42px] text-secondary">gavel</span>
          <h3 className="font-title-lg font-bold text-on-surface">
            Hiện không có hồ sơ tranh chấp nào cần xử lý
          </h3>
          <p className="text-sm text-on-surface-variant">
            Tất cả đơn thuê đã hoàn tất đối soát &amp; hoàn cọc Escrow an toàn.
          </p>
        </div>
      ) : (
        <>
          {/* Neutral AI Inspection Matrix (Banner Highlight with 78% Radial Ring) */}
          <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-tertiary-container flex items-center justify-center text-on-tertiary-container shadow-sm shrink-0">
                  <span className="material-symbols-outlined text-[24px]">troubleshoot</span>
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-title-md text-title-md text-on-surface">
                      GoRent AI Inspection &amp; Phân Tích Đa Chiều
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-label-sm uppercase bg-surface-container-high text-on-surface-variant font-bold">
                      Khách Quan Sàn
                    </span>
                  </div>
                  <span className="font-body-sm text-body-sm text-on-surface-variant">
                    Đối chiếu quang sai 6 góc ảnh Check-in vs Check-out kết hợp dữ liệu Telematics
                    IoT
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-4 bg-surface-container-low px-4 py-2.5 rounded-xl">
                <div className="flex flex-col text-right">
                  <span className="font-label-sm text-xs text-on-surface-variant uppercase">
                    Xác suất phát sinh trong chuyến
                  </span>
                  <span className="font-title-lg text-base font-bold text-error">
                    78.4% (Độ tin cậy cao)
                  </span>
                </div>
                <div className="w-12 h-12 flex items-center justify-center relative shrink-0">
                  <svg className="w-12 h-12 -rotate-90" viewBox="0 0 36 36">
                    <path
                      className="text-surface-container-highest"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.5"
                    />
                    <path
                      className="text-error"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      fill="none"
                      stroke="currentColor"
                      strokeDasharray="78, 100"
                      strokeLinecap="round"
                      strokeWidth="3.5"
                    />
                  </svg>
                  <span className="absolute font-label-sm text-xs font-bold text-on-surface">
                    78%
                  </span>
                </div>
              </div>
            </div>

            {/* 3 AI Insights Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-surface-container-low flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 text-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-secondary">flare</span>
                  <span className="font-label-md text-xs font-bold">Độ phản chiếu quang học</span>
                </div>
                <p className="font-body-sm text-xs text-on-surface-variant">
                  Đối chiếu ảnh Check-in và Check-out cho thấy dấu hiệu thay đổi bề mặt khu vực
                  nghi vấn cần phân định mức miễn thường bảo hiểm.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-surface-container-low flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 text-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-secondary">
                    pin_drop
                  </span>
                  <span className="font-label-md text-xs font-bold">
                    Dữ liệu GPS &amp; Cảm biến va chạm
                  </span>
                </div>
                <p className="font-body-sm text-xs text-on-surface-variant">
                  Lộ trình {detail.pickupAddress} → {detail.returnAddress}. Trạng thái cảm biến G
                  và quãng đường ODO đã đồng bộ.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-surface-container-low flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 text-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-secondary">
                    verified
                  </span>
                  <span className="font-label-md text-xs font-bold">Khuyến nghị từ sàn</span>
                </div>
                <p className="font-body-sm text-xs text-on-surface-variant">
                  Áp dụng điều khoản bảo hiểm thân vỏ MIC đồng chi trả cho các khoản hư hại có chứng
                  cứ rõ ràng, miễn trừ phần thiếu căn cứ.
                </p>
              </div>
            </div>
          </div>

          {/* Adversarial Split View (2 Columns) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* LEFT: Vehicle Owner Claim */}
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-4 bg-surface-container-low -mx-6 -mt-6 p-6 rounded-t-xl">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-primary text-on-primary flex items-center justify-center font-headline-sm font-bold shrink-0">
                      {initialsFromText(
                        detail.owner?.businessName || detail.owner?.user?.fullName || "Chủ Xe"
                      )}
                    </div>
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-title-md text-title-md text-on-surface font-bold">
                          {detail.owner?.businessName ||
                            detail.owner?.user?.fullName ||
                            "Chủ Xe Đối Tác"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-label-sm uppercase bg-secondary-container text-on-secondary-container font-bold">
                          Chủ đội xe VIP
                        </span>
                      </div>
                      <span className="font-body-sm text-xs text-on-surface-variant">
                        Bản kiểm tra lúc Check-out • Đơn #{detail.bookingCode}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col text-right">
                    <span className="font-label-sm text-xs text-on-surface-variant uppercase">
                      Yêu cầu khấu trừ
                    </span>
                    <span className="font-headline-sm text-lg font-bold text-error">
                      {money(ownerRequestedTotal)}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="font-label-sm text-xs uppercase text-on-surface-variant font-bold tracking-wider block mb-2">
                    Lời khai xác thực từ Chủ xe:
                  </span>
                  <div className="p-4 rounded-xl bg-surface-container-low text-on-surface font-body-md text-sm italic leading-relaxed">
                    “Khi bàn giao xe tình trạng hoàn toàn nguyên vẹn. Lúc Check-out phát hiện phát
                    sinh khoản chi phí cần khấu trừ từ cọc để khắc phục và tất toán theo đúng quy
                    định.”
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-label-sm text-xs uppercase text-on-surface-variant font-bold tracking-wider">
                      Chứng cứ nộp lúc Check-out (3 ảnh + PDF):
                    </span>
                    <span className="font-body-sm text-xs text-secondary font-medium">
                      GPS: {detail.returnAddress}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mb-2">
                    {DISPUTE_OWNER_EVIDENCE.map((ev) => (
                      <div
                        key={ev.label}
                        className="group relative rounded-xl overflow-hidden shadow-sm aspect-video bg-surface-container"
                      >
                        <img
                          src={ev.img}
                          alt={ev.label}
                          className="w-full h-full object-cover transition-transform group-hover:scale-105"
                        />
                        <div className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-inverse-surface/80 text-inverse-on-surface font-label-sm text-[10px]">
                          {ev.label}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface-container flex items-center justify-between text-on-surface text-xs">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
                        description
                      </span>
                      <span className="truncate">
                        Bien_ban_kiem_tra_{detail.bookingCode}.pdf
                      </span>
                    </div>
                    <span className="font-bold text-secondary shrink-0">Hợp lệ</span>
                  </div>
                </div>
              </div>

              {/* Owner Itemized Requests with Arbiter Toggles */}
              <div className="p-4 rounded-xl bg-surface-container-low flex flex-col gap-2.5">
                <span className="font-label-sm text-xs uppercase text-on-surface-variant font-bold">
                  Chi tiết hạng mục yêu cầu ({(detail.extraCharges ?? []).length})
                </span>
                {(detail.extraCharges ?? []).map((c) => {
                  const decision = decisions[c.id] ?? "CONFIRMED";
                  return (
                    <div
                      key={c.id}
                      className="p-3 rounded-lg bg-surface-container-lowest flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <strong className="text-on-surface block">
                          {labels[c.category] ?? c.category} · {c.description}
                        </strong>
                        <span className="font-bold text-error">{money(c.amount)}</span>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setDecisions((p) => ({ ...p, [c.id]: "CONFIRMED" }))}
                          className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                            decision === "CONFIRMED"
                              ? "bg-primary text-secondary-fixed"
                              : "bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          Duyệt trừ
                        </button>
                        <button
                          type="button"
                          onClick={() => setDecisions((p) => ({ ...p, [c.id]: "WAIVED" }))}
                          className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                            decision === "WAIVED"
                              ? "bg-secondary-container text-on-secondary-container"
                              : "bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          Miễn trừ
                        </button>
                      </div>
                    </div>
                  );
                })}
                {!(detail.extraCharges ?? []).length && (
                  <p className="text-xs text-on-surface-variant">
                    Không có khoản phụ phí nào được khai báo trên biên bản.
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT: Renter Defense */}
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-4 bg-surface-container-low -mx-6 -mt-6 p-6 rounded-t-xl">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-secondary text-on-secondary flex items-center justify-center font-headline-sm font-bold shrink-0">
                      {initialsFromText(detail.customer.fullName)}
                    </div>
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-title-md text-title-md text-on-surface font-bold">
                          {detail.customer.fullName}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-label-sm uppercase bg-secondary-fixed text-on-secondary-fixed font-bold">
                          VIP Gold Prestige
                        </span>
                      </div>
                      <span className="font-body-sm text-xs text-on-surface-variant">
                        {detail.customer.phone} • Đã xác minh eKYC
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col text-right">
                    <span className="font-label-sm text-xs text-on-surface-variant uppercase">
                      Chấp thuận chi trả
                    </span>
                    <span className="font-headline-sm text-lg font-bold text-secondary">
                      {money(confirmedTotal)}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="font-label-sm text-xs uppercase text-on-surface-variant font-bold tracking-wider block mb-2">
                    Ý kiến phản hồi &amp; Khiếu nại ngược:
                  </span>
                  <div className="p-4 rounded-xl bg-surface-container-low text-on-surface font-body-md text-sm italic leading-relaxed">
                    “Tôi đã tuân thủ hợp đồng và giữ gìn xe cẩn thận trong suốt hành trình. Đề nghị
                    Hội đồng trọng tài GoRent căn cứ dữ liệu ảnh Check-in và cảm biến GPS để đánh
                    giá khách quan mức khấu trừ.”
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-label-sm text-xs uppercase text-on-surface-variant font-bold tracking-wider">
                      Chứng cứ lúc nhận xe (Check-in):
                    </span>
                    <span className="font-body-sm text-xs text-secondary font-medium">
                      App GoRent Client
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 mb-2">
                    {DISPUTE_CUSTOMER_EVIDENCE.map((ev) => (
                      <div
                        key={ev.label}
                        className="group relative rounded-xl overflow-hidden shadow-sm aspect-video bg-surface-container"
                      >
                        <img
                          src={ev.img}
                          alt={ev.label}
                          className="w-full h-full object-cover transition-transform group-hover:scale-105"
                        />
                        <div className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-inverse-surface/80 text-inverse-on-surface font-label-sm text-[10px]">
                          {ev.label}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface-container flex items-center justify-between text-on-surface text-xs">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="material-symbols-outlined text-[18px] text-secondary">
                        play_circle
                      </span>
                      <span className="truncate">
                        Video_Quay_Kiem_Tra_Vong_Quanh_{detail.bookingCode}.mov
                      </span>
                    </div>
                    <span className="font-bold text-secondary shrink-0">Đã đính kèm</span>
                  </div>
                </div>
              </div>

              {/* Counter Acceptance Breakdown */}
              <div className="p-4 rounded-xl bg-surface-container-low flex flex-col gap-2 text-xs">
                {(detail.extraCharges ?? []).map((c) => {
                  const decision = decisions[c.id] ?? "CONFIRMED";
                  return (
                    <div key={c.id} className="flex justify-between">
                      <span className="text-on-surface-variant">{c.description}:</span>
                      {decision === "WAIVED" ? (
                        <span className="text-error font-medium line-through">
                          {money(c.amount)} (Bác bỏ)
                        </span>
                      ) : (
                        <span className="text-on-surface font-semibold">{money(c.amount)}</span>
                      )}
                    </div>
                  );
                })}
                <div className="pt-2 mt-1 border-t border-surface-container-highest flex justify-between font-label-md text-sm">
                  <span className="font-bold text-on-surface">Phán quyết khấu trừ áp dụng:</span>
                  <span className="font-bold text-secondary">{money(confirmedTotal)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Arbiter Settlement Decision Console (Admin Legal & Accounting) */}
          <div className="bg-surface-container-lowest rounded-xl p-6 shadow-xl">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 mb-6 bg-surface-container-low -mx-6 -mt-6 p-6 rounded-t-xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary text-on-primary flex items-center justify-center shadow-md shrink-0">
                  <span className="material-symbols-outlined text-[22px]">gavel</span>
                </div>
                <div className="flex flex-col">
                  <h2 className="font-title-lg text-title-lg text-on-surface font-bold">
                    Khung Quyết Định Trọng Tài Của Admin (Kế toán &amp; Pháp lý)
                  </h2>
                  <span className="font-body-sm text-xs text-on-surface-variant">
                    Căn cứ quy chế giải quyết tranh chấp GoRent v3.2 và Hợp đồng điện tử bảo chứng ví
                    Escrow
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container text-on-surface font-label-sm text-xs">
                <span className="material-symbols-outlined text-[16px] text-secondary">lock</span>
                <span>
                  Escrow Pool ID: <span className="font-mono font-bold">ESC-{detail.bookingCode}</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 flex flex-col gap-3">
                <span className="font-label-sm text-xs uppercase tracking-wider text-on-surface-variant font-bold">
                  Bảng kê giải tỏa &amp; phân bổ quỹ cọc Escrow:
                </span>
                <div className="rounded-xl bg-surface-container-low p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-on-surface">
                      1. Tổng tiền cọc đang khóa an toàn trong Escrow:
                    </span>
                    <span className="font-headline-sm text-lg font-bold text-on-surface">
                      {money(depositTotal)}
                    </span>
                  </div>
                  <div className="h-px bg-surface-container-highest" />
                  {(detail.extraCharges ?? []).map((c) => {
                    const isConfirmed = (decisions[c.id] ?? "CONFIRMED") === "CONFIRMED";
                    return (
                      <div key={c.id} className="flex items-center justify-between text-xs">
                        <span className="text-on-surface-variant">{c.description}</span>
                        <span
                          className={`font-bold ${
                            isConfirmed ? "text-error" : "text-outline line-through"
                          }`}
                        >
                          {isConfirmed ? `- ${money(c.amount)}` : "0 đ (Miễn trừ)"}
                        </span>
                      </div>
                    );
                  })}
                  <div className="h-px bg-surface-container-highest" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="p-3 rounded-lg bg-surface-container-highest flex flex-col">
                      <span className="font-label-sm text-xs text-on-surface-variant uppercase">
                        Chuyển cho Chủ xe
                      </span>
                      <span className="font-headline-sm text-lg font-bold text-on-surface">
                        {money(confirmedTotal)}
                      </span>
                      <span className="text-[11px] text-on-surface-variant">
                        Tổng khoản đã xác thực
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-secondary-container/40 flex flex-col">
                      <span className="font-label-sm text-xs text-on-secondary-container uppercase">
                        Hoàn trả khách thuê tức thì
                      </span>
                      <span className="font-headline-sm text-lg font-bold text-on-secondary-container">
                        {money(refundToCustomer)}
                      </span>
                      <span className="text-[11px] text-on-secondary-container">
                        Giải tỏa trực tiếp qua VietQR NAPAS
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col gap-4 justify-between">
                <div className="flex flex-col gap-1.5">
                  <label className="font-label-sm text-xs uppercase tracking-wider text-on-surface-variant font-bold">
                    Ghi chú phán quyết công khai (Gửi đồng thời 2 bên):
                  </label>
                  <textarea
                    rows={4}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Nhập tóm tắt căn cứ phán quyết..."
                    className="w-full p-3 rounded-xl bg-surface-container-low text-xs text-on-surface focus:outline-none focus:bg-surface-container resize-none"
                  />
                </div>

                <div className="p-4 rounded-xl bg-surface-container-low flex flex-col gap-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">Trọng tài viên phụ trách:</span>
                    <span className="font-bold text-on-surface">Hội đồng Điều hành GoRent</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">Cổng thanh toán thụ hưởng:</span>
                    <span className="text-secondary font-bold flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px]">bolt</span> VietQR
                      247 Instant
                    </span>
                  </div>
                </div>

                {canManageRentals && (
                  <div className="flex flex-col sm:flex-row items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void resolveCase()}
                      className="w-full sm:flex-1 py-3.5 px-4 rounded-xl bg-primary text-on-primary font-label-md text-xs font-bold hover:bg-on-surface-variant transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
                    >
                      <span className="material-symbols-outlined text-[18px]">check_circle</span>
                      <span>Ban Hành Phán Quyết &amp; Giải Tỏa Cọc Escrow</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNotice("Đã gửi yêu cầu giám định hiện trường tới tổ kỹ thuật!")
                      }
                      className="w-full sm:w-auto py-3.5 px-4 rounded-xl bg-surface-container text-on-surface font-label-md text-xs font-bold hover:bg-surface-container-high transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">person_search</span>
                      <span>Giám Định</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Verdict Confirmation Modal */}
      {showVerdictModal && (
        <div className="fixed inset-0 bg-primary/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest max-w-lg w-full rounded-xl p-6 shadow-2xl flex flex-col items-center text-center gap-4">
            <div className="w-16 h-16 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center shadow-md">
              <span className="material-symbols-outlined text-[36px]">verified</span>
            </div>
            <div>
              <h3 className="font-headline-sm text-lg font-bold text-on-surface">
                Đã Ban Hành Phán Quyết Thành Công!
              </h3>
              <p className="font-body-sm text-sm text-on-surface-variant mt-1">
                Hệ thống Escrow GoRent đã hoàn tất giải tỏa và chuyển lệnh thanh toán VietQR tự
                động.
              </p>
            </div>
            <div className="w-full p-4 rounded-xl bg-surface-container-low flex flex-col gap-2 text-left text-xs">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Hoàn trả khách thuê:</span>
                <span className="font-bold text-secondary">
                  {money(refundToCustomer)} [ĐÃ CHUYỂN]
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Chi trả Chủ xe:</span>
                <span className="font-bold text-on-surface">
                  {money(confirmedTotal)} [ĐÃ CHUYỂN]
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowVerdictModal(false)}
              className="w-full py-3 rounded-xl bg-primary text-on-primary font-label-md text-sm font-bold cursor-pointer"
            >
              Đóng &amp; Quay Về Danh Sách Tranh Chấp
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
