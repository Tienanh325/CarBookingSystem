import { useMemo, useState } from "react";
import { resolveVehicleImage } from "../services/vehicleMedia";
import { money, type Point, type Vehicle, type VehicleType } from "../types";

const HERO_IMG =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDGc5Sd65nyxGECke-VHOhParzEGQi018KPZ_vnvLBBZCjX756pqfgeN4zzxATLdlIlgEBjQ6q6H7hYN9KagAMzh3uhvdE5j810Isq2-7UD98xTCrqRlV2zFiKWGlS0tX3JZA59yC_6BwlpMtpgEvl3lpi3Gn4IHWKAAZDU-KUoOGaMCXORirZzJEA27Vji_JHkNdB_cy5y8FJeX5xZvmX2d_f3nvnPojjJhFS-46E";

const SERVICE_IMAGES = [
  "https://lh3.googleusercontent.com/aida-public/AB6AXuB-ueZuWNwr5WBclFLikpy1uIF_p7CkcFlZtsCTzPYrwO54SqscGnm6tqhLgFBYsyKLhFB9x9cSbzEeXuexsEMZwqK_ysarO7LcwKzyUBCYVT_6kl_UL3zAbL2kX15QDreoUa_u31L6Xv2mtiQMr0VuFHrzF77XQoBQcVMRTGIb_a3vhJ3Otx4WsWqN8k3jnlIWbWFaSmfweUqJCtDiLwEcnTz_xzdJofuiZJtiEe8",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuD9wT8Ctze22lfr99FoqxHqwf5ymq2cxOhfTA0W_zlt8T7W-pkFL1j-v3qz5dKPkPrh63jS3O-mIgEYxAlYsw0_-NIipeXDD_U2jBUhJn3Gs_73fg82gQRxcujSruy_IF9EMLSiSaCrWa7I2q-IO9l_93WdIX0pmIpXhabbdNuyRLNJO2p_Z9PHbOD6zYJK28yum3SdnxlBhW8lOPbdzZg_lLcc1b9kWWXIqn1LeZ8",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuCUI2VKCwl2hh-9ijMfBSC-k7MsxLA9NskASmD3Z-FMPSIuHFqzFrffzKDWd2M9j9u4yUgT1kPR2yuJGPhnFd3TUgzlvkiv5wDjwS0BN8JeTTCPFqzVBiAO4FkSbjdIH4N51Kdu_P9GI9migaWjS7TTVwXXVy959LFsR11xw2MuaJ55QVmq_bsX_2iw-Sj9P4L3JF1ctHtaeTKAw9zRY8Hila1-7V8IoZooYSKua0A"
];

const SHOWROOM_LOCATIONS: { id: string; label: string; point: Point }[] = [
  {
    id: "sg",
    label: "TP. Hồ Chí Minh",
    point: { address: "TP. Hồ Chí Minh" }
  },
  {
    id: "hn",
    label: "Hà Nội",
    point: { address: "Hà Nội" }
  },
  {
    id: "dn",
    label: "Đà Nẵng",
    point: { address: "Đà Nẵng" }
  },
  {
    id: "nt",
    label: "Nha Trang",
    point: { address: "Nha Trang" }
  },
  {
    id: "pq",
    label: "Phú Quốc",
    point: { address: "Phú Quốc" }
  }
];

function tierBadgeForVehicle(v: Vehicle): { label: string; style: string } {
  const rate = Number(v.dailyRate);
  if (v.seats >= 9) {
    return {
      label: "Chuyên cơ mặt đất",
      style: "bg-secondary-container text-on-secondary-container font-bold"
    };
  }
  if (rate >= 2_500_000) {
    return {
      label: "VIP Luxury",
      style: "bg-secondary-container text-on-secondary-container font-bold"
    };
  }
  if (v.seats >= 7) {
    return {
      label: "Gia đình cao cấp",
      style: "bg-surface-container-high text-on-surface font-bold"
    };
  }
  return {
    label: v.ownershipType === "PLATFORM" ? "GoRent Official" : "Du lịch việt dã",
    style: "bg-surface-container-highest text-on-surface font-bold"
  };
}

export interface CustomerHomeViewProps {
  vehicles: Vehicle[];
  vehicleTypes: VehicleType[];
  defaultStartAt: string;
  defaultEndAt: string;
  onExploreCatalog: (filters?: {
    rentalMode?: "SELF_DRIVE" | "WITH_DRIVER";
    vehicleTypeId?: string;
    address?: Point | null;
    startAt?: string;
    endAt?: string;
  }) => void;
  onOpenPrivateDriver: (preset?: {
    pickup?: Point | null;
    packageType?: "HOURLY" | "DAILY" | "INTERCITY";
  }) => void;
  onSelectVehicle: (vehicleId: string) => void;
}

export function CustomerHomeView({
  vehicles,
  vehicleTypes,
  defaultStartAt,
  defaultEndAt,
  onExploreCatalog,
  onOpenPrivateDriver,
  onSelectVehicle
}: CustomerHomeViewProps) {
  const [dockTab, setDockTab] = useState<"SELF_DRIVE" | "WITH_DRIVER">("SELF_DRIVE");
  const [selectedLocId, setSelectedLocId] = useState("sg");
  const [dockStartAt, setDockStartAt] = useState(defaultStartAt);
  const [dockEndAt, setDockEndAt] = useState(defaultEndAt);
  const [dockCategory, setDockCategory] = useState("all");
  const [fleetFilter, setFleetFilter] = useState("ALL");

  const selectedLocation =
    SHOWROOM_LOCATIONS.find((l) => l.id === selectedLocId)?.point ?? SHOWROOM_LOCATIONS[0].point;

  const filteredFleet = useMemo(() => {
    const base = vehicles.filter((v) => {
      if (fleetFilter === "ALL") return true;
      if (fleetFilter === "FAMILY") return v.seats >= 4 && v.seats <= 7 && Number(v.dailyRate) < 2_500_000;
      if (fleetFilter === "VIP") return Number(v.dailyRate) >= 2_500_000;
      if (fleetFilter === "EVENT")
        return v.supportedModes !== "SELF_DRIVE" || Number(v.dailyRate) >= 2_000_000;
      if (fleetFilter === "LIMO") return v.seats >= 7;
      return v.vehicleTypeId === fleetFilter;
    });
    return base.slice(0, 6);
  }, [vehicles, fleetFilter]);

  function handleDockSearch() {
    const matchedType =
      dockCategory !== "all" ? (vehicleTypes.find((t) => t.id === dockCategory)?.id ?? "") : "";
    onExploreCatalog({
      rentalMode: dockTab === "SELF_DRIVE" ? "SELF_DRIVE" : "WITH_DRIVER",
      vehicleTypeId: matchedType,
      address: selectedLocation,
      startAt: dockStartAt,
      endAt: dockEndAt
    });
  }

  return (
    <div className="flex flex-col w-full bg-surface">
      {/* 1. HERO SECTION & FLOATING SEARCH WIDGET */}
      <section className="relative w-full overflow-hidden">
        {/* Cinematic Full-Bleed Background Container */}
        <div
          className="relative w-full  bg-cover bg-center flex flex-col justify-between"
          style={{ backgroundImage: `url('${HERO_IMG}')` }}
        >
          {/* Atmospheric Gradients & Tonal Scrims */}
          <div className="absolute inset-0 bg-gradient-to-t from-primary-container via-primary-container/70 to-primary-container/40" />
          <div className="absolute inset-0 bg-radial-vignette pointer-events-none" />

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 w-full pt-8 sm:pt-20 pb-12 sm:pb-20 text-center">
            <h1 className="font-bold text-[28px] sm:text-5xl text-white tracking-tight">Bạn muốn đi đâu?</h1>
            <p className="text-white/90 text-sm sm:text-lg mt-2">
              Chọn xe tự lái, xe có tài xế hoặc thuê tài xế lái xe của bạn.
            </p>
          </div>

          {/* Subtle bottom transition */}
          <div className="w-full h-12 bg-gradient-to-t from-surface to-transparent" />
        </div>

        {/* Floating Modular Booking Dock */}
        <div className="relative z-20 max-w-7xl mx-auto px-3 sm:px-gutter -mt-16 w-full">
          <div className="bg-surface-container-lowest rounded-2xl shadow-[0_24px_48px_-8px_rgba(15,23,42,0.12),0_8px_16px_-4px_rgba(15,23,42,0.04)] p-3 md:p-space-lg">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 mb-4 text-sm font-semibold">
              {(["SELF_DRIVE", "WITH_DRIVER"] as const).map((mode, i) => (
                <button
                  type="button"
                  key={mode}
                  aria-pressed={dockTab === mode}
                  onClick={() => setDockTab(mode)}
                  className={
                    "py-3 rounded-lg " +
                    (dockTab === mode ? "bg-primary text-white shadow-sm" : "text-slate-600")
                  }
                >
                  {i === 0 ? "Xe tự lái" : "Có tài xế"}
                </button>
              ))}
              <button
                type="button"
                className="py-3 rounded-lg text-slate-600 hover:bg-white"
                onClick={() => onOpenPrivateDriver()}
              >
                Tài xế riêng
              </button>
            </div>

            {/* 5-Column Search Inputs Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 md:gap-space-sm items-center">
              {/* 1. Pickup Location */}
              <div className="lg:col-span-3 bg-surface-container-low hover:bg-surface-container transition-colors rounded-xl p-space-sm flex items-center gap-space-sm">
                <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center shrink-0 shadow-sm text-on-surface">
                  <span className="material-symbols-outlined text-[20px]">location_on</span>
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Điểm nhận xe
                  </span>
                  <select
                    value={selectedLocId}
                    onChange={(e) => setSelectedLocId(e.target.value)}
                    aria-label="Điểm nhận xe"
                    className="bg-transparent font-title-md text-title-md text-on-surface font-semibold focus:outline-none cursor-pointer truncate"
                  >
                    {SHOWROOM_LOCATIONS.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 2. Pickup Date & Time */}
              <div className="lg:col-span-2 bg-surface-container-low hover:bg-surface-container transition-colors rounded-xl p-space-sm flex items-center gap-space-sm">
                <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center shrink-0 shadow-sm text-on-surface">
                  <span className="material-symbols-outlined text-[20px]">calendar_today</span>
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Ngày nhận
                  </span>
                  <input
                    type="datetime-local"
                    aria-label="Ngày nhận"
                    value={dockStartAt}
                    onChange={(e) => setDockStartAt(e.target.value)}
                    className="bg-transparent font-title-md text-[13px] text-on-surface font-semibold focus:outline-none w-full cursor-pointer"
                  />
                </div>
              </div>

              {(!dockStartAt || !dockEndAt || dockStartAt >= dockEndAt) && (
                <p role="alert">Hãy chọn giờ trả xe sau giờ nhận xe.</p>
              )}
              <div className="lg:col-span-2 bg-surface-container-low hover:bg-surface-container transition-colors rounded-xl p-space-sm flex items-center gap-space-sm">
                <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center shrink-0 shadow-sm text-on-surface">
                  <span className="material-symbols-outlined text-[20px]">event_repeat</span>
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Ngày trả
                  </span>
                  <input
                    type="datetime-local"
                    aria-label="Ngày trả"
                    value={dockEndAt}
                    onChange={(e) => setDockEndAt(e.target.value)}
                    className="bg-transparent font-title-md text-[13px] text-on-surface font-semibold focus:outline-none w-full cursor-pointer"
                  />
                </div>
              </div>

              {/* 4. Category Dropdown */}
              <div className="lg:col-span-3 bg-surface-container-low hover:bg-surface-container transition-colors rounded-xl p-space-sm flex items-center gap-space-sm">
                <div className="w-10 h-10 rounded-lg bg-surface-container-lowest flex items-center justify-center shrink-0 shadow-sm text-on-surface">
                  <span className="material-symbols-outlined text-[20px]">tune</span>
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Phân khúc xe
                  </span>
                  <select
                    value={dockCategory}
                    onChange={(e) => setDockCategory(e.target.value)}
                    aria-label="Phân khúc xe"
                    className="bg-transparent font-title-md text-title-md text-on-surface font-semibold focus:outline-none cursor-pointer truncate"
                  >
                    <option value="all">Tất cả phân khúc</option>
                    {vehicleTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.capacity} chỗ)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 5. CTA Button */}
              <div className="lg:col-span-2 w-full">
                <button
                  type="button"
                  disabled={!dockStartAt || !dockEndAt || dockStartAt >= dockEndAt}
                  onClick={handleDockSearch}
                  className="w-full h-full min-h-[52px] bg-secondary-container hover:bg-secondary-fixed text-on-secondary-container transition-all rounded-xl font-label-md text-label-md font-bold px-space-md py-space-sm flex items-center justify-center gap-space-xs shadow-[0_8px_20px_-4px_rgba(254,212,136,0.5)] cursor-pointer"
                >
                  <span>Tìm xe ngay</span>
                  <span className="material-symbols-outlined text-[20px]">search</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 py-8 grid md:grid-cols-3 gap-4" aria-label="Dịch vụ thuê xe">
        {[
          {
            title: "Thuê xe tự lái",
            text: "Tự chọn xe và thời gian nhận trả. Cần giấy phép lái xe phù hợp.",
            open: () => onExploreCatalog({ rentalMode: "SELF_DRIVE" })
          },
          {
            title: "Thuê xe có tài xế",
            text: "Chọn xe phù hợp với hành trình và xem chi phí tài xế trong báo giá.",
            open: () => onExploreCatalog({ rentalMode: "WITH_DRIVER" })
          },
          {
            title: "Thuê tài xế riêng",
            text: "Tài xế lái xe của bạn. Gói theo giờ có thời lượng tối thiểu 3 giờ.",
            open: () => onOpenPrivateDriver()
          }
        ].map((service, i) => (
          <button
            type="button"
            key={service.title}
            onClick={service.open}
            className="bg-white rounded-2xl text-left overflow-hidden shadow-sm hover:shadow-md flex flex-col"
          >
            <img src={SERVICE_IMAGES[i]} alt="" className="hidden sm:block w-full h-36 object-cover" />
            <span className="p-5">
              <strong className="block mb-2 text-lg">{service.title} →</strong>
              <span className="text-slate-600 text-sm">{service.text}</span>
            </span>
          </button>
        ))}
      </section>

      {/* 3. DANH SÁCH XE NỔI BẬT (FEATURED FLEET) */}
      <section className="w-full max-w-7xl mx-auto px-gutter py-16">
        <div className="flex flex-col items-center text-center max-w-3xl mx-auto mb-space-xl">
          <div className="flex items-center gap-space-xs mb-space-xs">
            <span className="w-6 h-[2px] bg-secondary" />
            <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary font-bold">
              Bộ sưu tập xe
            </span>
            <span className="w-6 h-[2px] bg-secondary" />
          </div>
          <h2 className="font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface tracking-tight mb-space-xs">
            Dàn Xe Tuyển Chọn Sẵn Sàng Phục Vụ
          </h2>
          <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
            Chọn xe để xem hình ảnh, lịch trống và báo giá theo thời gian thuê.
          </p>

          {/* Filter Pills Bar */}
          <div className="flex flex-wrap items-center justify-center gap-space-xs mt-space-lg p-1.5 bg-surface-container-low rounded-2xl">
            {[
              { id: "ALL", label: `Tất cả xe (${vehicles.length})` },
              { id: "FAMILY", label: "Xe 4 - 7 chỗ gia đình" },
              { id: "VIP", label: "Xe sang VIP & Doanh nhân" },
              { id: "EVENT", label: "Xe mui trần & Sự kiện" },
              { id: "LIMO", label: "Limousine thương gia" }
            ].map((pill) => {
              const active = fleetFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFleetFilter(pill.id)}
                  className={`px-space-md py-2 rounded-xl font-label-md text-label-md transition-all cursor-pointer ${
                    active
                      ? "bg-surface-container-lowest text-on-surface font-bold shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 6 Rich Car Cards Desktop Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter">
          {!filteredFleet.length && <p>Chưa có xe phù hợp.</p>}
          {filteredFleet.map((vehicle) => {
            const img = resolveVehicleImage(vehicle);
            const badge = tierBadgeForVehicle(vehicle);
            const amenities = (vehicle.features ?? []).slice(0, 4);
            return (
              <div
                key={vehicle.id}
                className="bg-surface-container-lowest rounded-2xl overflow-hidden shadow-[0_4px_20px_-2px_rgba(15,23,42,0.04)] hover:shadow-[0_16px_32px_-4px_rgba(15,23,42,0.08)] transition-all flex flex-col group"
              >
                <div className="relative h-56 bg-surface-container overflow-hidden">
                  <img
                    src={img}
                    alt={`${vehicle.brand} ${vehicle.model}`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-space-sm left-space-sm">
                    <span
                      className={`px-space-sm py-0.5 rounded-full font-label-sm text-label-sm shadow-sm ${badge.style}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="absolute top-space-sm right-space-sm px-space-sm py-0.5 rounded-full bg-surface-container-lowest/80 backdrop-blur-md flex items-center gap-1 font-label-sm text-label-sm text-on-surface">
                    <span className="material-symbols-outlined ms-fill text-[16px] text-secondary">star</span>
                    <span className="font-bold">
                      {vehicle._count?.ratings ? Number(vehicle.ratingAvg).toFixed(1) : "Chưa có đánh giá"}
                    </span>
                    <span className="text-on-surface-variant">({vehicle.totalRentals ?? 0} chuyến)</span>
                  </div>
                </div>

                <div className="p-space-lg flex flex-col flex-1 justify-between">
                  <div>
                    <h4 className="font-title-lg text-title-lg text-on-surface font-bold mb-space-xs">
                      {vehicle.brand} {vehicle.model} {vehicle.year}
                    </h4>

                    {/* Spec Pills */}
                    <div className="grid grid-cols-2 gap-space-xs my-space-sm p-space-sm rounded-xl bg-surface-container-low font-body-sm text-body-sm text-on-surface-variant">
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[16px]">
                          airline_seat_recline_extra
                        </span>
                        <span>
                          {vehicle.seats} Chỗ {Number(vehicle.dailyRate) >= 2_500_000 ? "VIP" : ""}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[16px]">speed</span>
                        <span>{vehicle.transmission === "MANUAL" ? "Số sàn MT" : "Tự động AT"}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[16px]">
                          {vehicle.supportedModes === "WITH_DRIVER" ? "badge" : "directions_car"}
                        </span>
                        <span>
                          {vehicle.supportedModes === "WITH_DRIVER"
                            ? "Kèm tài xế VIP"
                            : vehicle.supportedModes === "SELF_DRIVE"
                              ? "Tự lái linh hoạt"
                              : "Tự lái / Có tài"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[16px]">local_gas_station</span>
                        <span>
                          {vehicle.fuelType === "ELECTRIC"
                            ? "Thuần điện"
                            : vehicle.fuelType === "DIESEL"
                              ? "Dầu Diesel"
                              : "Động cơ Xăng"}
                        </span>
                      </div>
                    </div>

                    {/* Amenities */}
                    <div className="flex flex-wrap gap-1.5 mb-space-md">
                      {amenities.map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-md bg-surface-container text-on-surface font-body-sm text-[12px]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-space-sm flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-label-sm text-label-sm text-on-surface-variant block">
                        Giá thuê ngày
                      </span>
                      <span className="font-title-lg text-title-lg text-on-surface font-bold whitespace-nowrap">
                        {money(vehicle.dailyRate)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectVehicle(vehicle.id)}
                      className="px-4 py-2 bg-primary-container text-white hover:bg-black rounded-xl text-[13px] font-semibold whitespace-nowrap shrink-0 ml-auto transition-all shadow-sm cursor-pointer"
                    >
                      Xem chi tiết
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Fleet CTA */}
        <div className="mt-space-xl flex justify-center">
          <button
            type="button"
            onClick={() => onExploreCatalog()}
            className="px-space-xl py-space-sm bg-surface-container hover:bg-surface-container-high text-on-surface rounded-xl font-label-md text-label-md font-semibold transition-all inline-flex items-center gap-space-xs cursor-pointer"
          >
            <span>Xem toàn bộ danh mục xe &amp; Bảng giá chi tiết</span>
            <span className="material-symbols-outlined text-[18px]">east</span>
          </button>
        </div>
      </section>
    </div>
  );
}
