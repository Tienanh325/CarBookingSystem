import { useMemo, useState } from "react";
import { money, type Point, type Vehicle, type VehicleType } from "../types";

const HERO_IMG =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDGc5Sd65nyxGECke-VHOhParzEGQi018KPZ_vnvLBBZCjX756pqfgeN4zzxATLdlIlgEBjQ6q6H7hYN9KagAMzh3uhvdE5j810Isq2-7UD98xTCrqRlV2zFiKWGlS0tX3JZA59yC_6BwlpMtpgEvl3lpi3Gn4IHWKAAZDU-KUoOGaMCXORirZzJEA27Vji_JHkNdB_cy5y8FJeX5xZvmX2d_f3nvnPojjJhFS-46E";

const SERVICE_IMAGES = [
  "https://lh3.googleusercontent.com/aida-public/AB6AXuB-ueZuWNwr5WBclFLikpy1uIF_p7CkcFlZtsCTzPYrwO54SqscGnm6tqhLgFBYsyKLhFB9x9cSbzEeXuexsEMZwqK_ysarO7LcwKzyUBCYVT_6kl_UL3zAbL2kX15QDreoUa_u31L6Xv2mtiQMr0VuFHrzF77XQoBQcVMRTGIb_a3vhJ3Otx4WsWqN8k3jnlIWbWFaSmfweUqJCtDiLwEcnTz_xzdJofuiZJtiEe8",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuD9wT8Ctze22lfr99FoqxHqwf5ymq2cxOhfTA0W_zlt8T7W-pkFL1j-v3qz5dKPkPrh63jS3O-mIgEYxAlYsw0_-NIipeXDD_U2jBUhJn3Gs_73fg82gQRxcujSruy_IF9EMLSiSaCrWa7I2q-IO9l_93WdIX0pmIpXhabbdNuyRLNJO2p_Z9PHbOD6zYJK28yum3SdnxlBhW8lOPbdzZg_lLcc1b9kWWXIqn1LeZ8",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuCUI2VKCwl2hh-9ijMfBSC-k7MsxLA9NskASmD3Z-FMPSIuHFqzFrffzKDWd2M9j9u4yUgT1kPR2yuJGPhnFd3TUgzlvkiv5wDjwS0BN8JeTTCPFqzVBiAO4FkSbjdIH4N51Kdu_P9GI9migaWjS7TTVwXXVy959LFsR11xw2MuaJ55QVmq_bsX_2iw-Sj9P4L3JF1ctHtaeTKAw9zRY8Hila1-7V8IoZooYSKua0A"
];

const CORPORATE_BANNER_IMG =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDMHa1tr4LFSuOgcVtegv1CgDOCETjRBwn8IF9BvCFe_vV4vCcJtTxasYUJCf4krZ_WPHU8G2G_2JXl7ZN9uznCGw-3ej2P99Fp4fmP3PbBTS0lpws_VISFveftdptWFYgExtD5E8kEAi_aYe6vZIoPgSNeysUFasp9RsmmckmngZ8WpgfZBFpJ9SxltA3yn4r7TRoZoVbcTnKUEwumQMWBFURUlY9gieYlmRv-vuQ";

const SHOWCASE_CAR_IMAGES = [
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDCVjEu1ANmDdCqm2IY6KY1sQL080O4xREUfjqnRthz2rJ0Z5_y3aYJtPpLSzeNrbKRDDMAFuHxBtt_5dLsQN4LBk8jMOm566ixQmkXZbMeOwm5tmMemOcQ_CnC00FC37Or2TmafqEj-K3X2daEDF9JcsrRpQLV_kDMDBhJU2sMNd1MdxAJpTWnkofCs8gySTy55tkIpMNKZevpru70dA0e28IZybAYBZ4KVNoyWck",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuAQV8GSWibe9iQ13ibSlKroybk99vrkBbToQZBTXtlzPznVR-sPYMkFpC1HnetXlactjF3-1887rVH9WyNlgDz7SpgNXxceVoIBjSiEHt4xbdbhVyJizor183S4iYeL5z7NBoRFk4P-xf9YyPA15s4px4fhtIqeC6kTMKDFqPQdU0dGi-gtmOMBQmqlTAOongtnARPG9jLCbEm2rwO0fAQEVFH2rwrr-SW18vnB3_E",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuAKsBrpdIe_tmwWHWioCmMTTq7IfZ0VKyf3hIXrIa6GKYsGUFB9KqLjXkDZo0fNTlPSfNlaEJX9fdRyliech8TB4YCOY5Y4dcFZIZqW5c6gck0dikS4PJUKZ7j_cHFt49_xQj3lvZltAW5cQW1klShAjkSYflS4uWkK-ywz5F_2kUBblnygDan7D6IzgajPPEAPW-iS_HupoC9Ga25qwPjZDhhdcSn-IIxDPxpsq5k",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDGtJfF38WYCGw-LZiNkvKPNiQCkoZG-CpGP3VbMPS7z1LBLq5fcqgkObhoLoETTRy1VEVUeelmIqH9AeD0eII5HioXI75MaLSls0PxxnEXURqGcVADbizRUUIxW3RBRD_SJxlmBQZ8sfFbb8y47U6mzbtls64w1_RJdT42HvCBPsqehUPSjZyh3hS8fCMDAciMc7d5NmaKAONQJQxdyb49pbfg-7BjnygU-LkmAQs",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuAvaKnzwoJe9fzMYFYeHNwlOoP5GZNiNc6-qIEy5gIW84NtIiCt4olCJyY4EcuIbaeMyFSf7HWmeq6Lq0ltmPxl6yV8gHMFtWJMLZMJgpQj3oDaRDmlBeK-8shM8o9dQVW5pq8SnKPwmnxcxEwLuz429gDYHm6zR43_1o43mgcWQkAl7vRnEnDaRAOQ4T1ZFE5waaAFRUfWddCzAfBc26xsl7rkgO_7kNP7BUZgAxE",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDVhY0_iJG5p7othqYAgMcxX_XLSYybBsYBy5NNXDITGsM_j92duXEslRBpqbrmDw7RzhhduPPhQ10BAhnPP-4c3thzdQKvSuqQZXxx8FI9ao_3HQGthpQSLBsjkUQ3m2cyKbFBcCk1PgRLmEhZMR46fudsEHol3Dc8gu_cIlc27Lg4l-919iF-ag9jX_F3TDAwN5gAOlpuLlm_r9vNM1JjB0vmSC3XxHPuO7huLkY"
];

const SHOWROOM_LOCATIONS: { id: string; label: string; point: Point }[] = [
  {
    id: "sg",
    label: "TP. Hồ Chí Minh (Showroom Q1 & Sân bay TSN)",
    point: { lat: 10.7769, lng: 106.7009, address: "TP. Hồ Chí Minh" }
  },
  {
    id: "hn",
    label: "Hà Nội (Sân bay Nội Bài & Hoàn Kiếm)",
    point: { lat: 21.0285, lng: 105.8542, address: "Hà Nội" }
  },
  {
    id: "dn",
    label: "Đà Nẵng & Hội An",
    point: { lat: 16.0544, lng: 108.2022, address: "Đà Nẵng" }
  },
  {
    id: "nt",
    label: "Nha Trang (Cam Ranh)",
    point: { lat: 12.2388, lng: 109.1967, address: "Nha Trang" }
  },
  {
    id: "pq",
    label: "Phú Quốc (Giao tận resort)",
    point: { lat: 10.2899, lng: 103.984, address: "Phú Quốc" }
  }
];

function amenitiesForVehicle(v: Vehicle, index: number): string[] {
  const rate = Number(v.dailyRate);
  if (v.fuelType === "ELECTRIC") {
    return ["Pin 400km+/sạc", "ADAS hỗ trợ lái", "Sạc nhanh DC"];
  }
  if (v.seats >= 9) {
    return ["Quầy mini-bar", "Ghế massage phi trọng lực", "Sạc không dây từng ghế"];
  }
  if (v.seats >= 7 && rate >= 1_500_000) {
    return ["Ghế Ottoman ngả 180°", "Cửa lùa điện", 'Màn hình trần 17.3"'];
  }
  if (rate >= 2_500_000) {
    return ["Ghế da Nappa", "Burmester 3D", "Tủ lạnh mini"];
  }
  if (index % 2 === 0) {
    return ["Camera 360°", "Cảm biến áp suất lốp", "Apple CarPlay"];
  }
  return ["Dẫn động linh hoạt", "Cốp điện rảnh tay", "Khử khuẩn Nano"];
}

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
  const [dockTab, setDockTab] = useState<"SELF_DRIVE" | "WITH_DRIVER" | "EVENTS" | "DRIVER_ONLY">(
    "WITH_DRIVER"
  );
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
      if (fleetFilter === "EVENT") return v.supportedModes !== "SELF_DRIVE" || Number(v.dailyRate) >= 2_000_000;
      if (fleetFilter === "LIMO") return v.seats >= 7;
      return v.vehicleTypeId === fleetFilter;
    });
    return (base.length ? base : vehicles).slice(0, 6);
  }, [vehicles, fleetFilter]);

  function handleDockSearch() {
    if (dockTab === "DRIVER_ONLY") {
      onOpenPrivateDriver({ pickup: selectedLocation });
      return;
    }
    const matchedType =
      dockCategory !== "all"
        ? vehicleTypes.find((t) => t.id === dockCategory)?.id ?? ""
        : "";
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
      <section className="relative w-full -mt-20 overflow-hidden">
        {/* Cinematic Full-Bleed Background Container */}
        <div
          className="relative w-full min-h-[780px] bg-cover bg-center flex flex-col justify-between"
          style={{ backgroundImage: `url('${HERO_IMG}')` }}
        >
          {/* Atmospheric Gradients & Tonal Scrims */}
          <div className="absolute inset-0 bg-gradient-to-t from-primary-container via-primary-container/70 to-primary-container/40" />
          <div className="absolute inset-0 bg-radial-vignette pointer-events-none" />

          {/* Hero Header & Content Clearance */}
          <div className="relative z-10 max-w-7xl mx-auto px-gutter w-full pt-36 pb-28 flex flex-col items-center text-center">
            {/* Floating Prestige Pill */}
            <div className="inline-flex items-center gap-space-xs px-space-md py-1.5 rounded-full bg-surface-container-lowest/10 backdrop-blur-md mb-space-lg shadow-sm">
              <span className="w-2 h-2 rounded-full bg-secondary-fixed animate-ping" />
              <span className="w-2 h-2 rounded-full bg-secondary-fixed -ml-2.5" />
              <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary-fixed">
                Chuẩn mực vận tải hạng sang 5 sao
              </span>
            </div>

            {/* Headline & Editorial Tagline */}
            <h1 className="font-display text-display-mobile sm:text-display text-white max-w-4xl tracking-tight leading-[1.1] mb-space-md drop-shadow-sm">
              Hành trình đẳng cấp — <br className="hidden sm:inline" />
              <span className="bg-gradient-to-r from-secondary-fixed via-secondary-container to-secondary-fixed-dim bg-clip-text text-transparent">
                Trọn vẹn mọi khoảnh khắc
              </span>
            </h1>

            <p className="font-body-lg text-body-md sm:text-body-lg text-inverse-on-surface/90 max-w-2xl leading-relaxed mb-space-xl font-normal">
              Dịch vụ cho thuê xe đa phân khúc hàng đầu Việt Nam: từ xe du lịch gia đình linh hoạt đến chuyên
              xa đón tiếp nguyên thủ, sự kiện và tiệc cưới trang trọng.
            </p>

            {/* Trust Badges Bar */}
            <div className="flex flex-wrap items-center justify-center gap-space-sm sm:gap-space-lg text-inverse-on-surface/80">
              <div className="flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-surface-container-lowest/10 backdrop-blur-sm shadow-sm">
                <span className="material-symbols-outlined text-secondary-fixed text-[18px]">verified</span>
                <span className="font-label-md text-label-md text-white font-medium">
                  500+ Xe đời mới (2022-2024)
                </span>
              </div>
              <div className="flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-surface-container-lowest/10 backdrop-blur-sm shadow-sm">
                <span className="material-symbols-outlined text-secondary-fixed text-[18px]">shield</span>
                <span className="font-label-md text-label-md text-white font-medium">
                  Bảo hiểm 100% hai chiều
                </span>
              </div>
              <div className="flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-surface-container-lowest/10 backdrop-blur-sm shadow-sm">
                <span className="material-symbols-outlined text-secondary-fixed text-[18px]">near_me</span>
                <span className="font-label-md text-label-md text-white font-medium">
                  Giao xe tận nơi trong 30 phút
                </span>
              </div>
            </div>
          </div>

          {/* Subtle bottom transition */}
          <div className="w-full h-12 bg-gradient-to-t from-surface to-transparent" />
        </div>

        {/* Floating Modular Booking Dock */}
        <div className="relative z-20 max-w-7xl mx-auto px-gutter -mt-16 w-full">
          <div className="bg-surface-container-lowest rounded-2xl shadow-[0_24px_48px_-8px_rgba(15,23,42,0.12),0_8px_16px_-4px_rgba(15,23,42,0.04)] p-space-md md:p-space-lg">
            {/* Segmented Tab Navigation */}
            <div className="flex flex-wrap items-center gap-space-xs mb-space-md pb-space-sm">
              <button
                type="button"
                onClick={() => setDockTab("SELF_DRIVE")}
                className={`flex items-center gap-space-xs px-space-md py-2.5 rounded-xl font-label-md text-label-md transition-all cursor-pointer ${
                  dockTab === "SELF_DRIVE"
                    ? "bg-primary-container text-white shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">directions_car</span>
                <span>Thuê xe du lịch</span>
                <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-secondary-container text-on-secondary-container uppercase">
                  Phổ biến
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDockTab("WITH_DRIVER")}
                className={`flex items-center gap-space-xs px-space-md py-2.5 rounded-xl font-label-md text-label-md transition-all cursor-pointer ${
                  dockTab === "WITH_DRIVER"
                    ? "bg-primary-container text-white shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">sensor_door</span>
                <span>Thuê xe sang</span>
                <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-secondary-fixed text-on-secondary-fixed uppercase">
                  VIP Concierge
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDockTab("EVENTS")}
                className={`flex items-center gap-space-xs px-space-md py-2.5 rounded-xl font-label-md text-label-md transition-all cursor-pointer ${
                  dockTab === "EVENTS"
                    ? "bg-primary-container text-white shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">celebration</span>
                <span>Thuê xe sự kiện &amp; Cưới hỏi</span>
                <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-surface-container-high text-on-surface uppercase">
                  Nghi lễ
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDockTab("DRIVER_ONLY")}
                className={`flex items-center gap-space-xs px-space-md py-2.5 rounded-xl font-label-md text-label-md transition-all cursor-pointer ${
                  dockTab === "DRIVER_ONLY"
                    ? "bg-primary-container text-white shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">badge</span>
                <span>Thuê tài xế riêng</span>
                <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-secondary-fixed/70 text-on-secondary-fixed uppercase">
                  Lái xe của bạn
                </span>
              </button>
            </div>

            {/* 5-Column Search Inputs Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-space-sm items-center">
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

              {/* 3. Return Date & Time */}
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
                  onClick={handleDockSearch}
                  className="w-full h-full min-h-[52px] bg-secondary-container hover:bg-secondary-fixed text-on-secondary-container transition-all rounded-xl font-label-md text-label-md font-bold px-space-md py-space-sm flex items-center justify-center gap-space-xs shadow-[0_8px_20px_-4px_rgba(254,212,136,0.5)] cursor-pointer"
                >
                  <span>{dockTab === "DRIVER_ONLY" ? "Đặt tài xế" : "Tìm xe ngay"}</span>
                  <span className="material-symbols-outlined text-[20px]">search</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. PHÂN LOẠI DỊCH VỤ (3 SERVICE CARDS) */}
      <section className="w-full max-w-7xl mx-auto px-gutter pt-24 pb-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-space-xl">
          <div className="flex flex-col gap-space-xs max-w-2xl">
            <div className="flex items-center gap-space-xs">
              <span className="w-8 h-[2px] bg-secondary" />
              <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary font-bold">
                Danh mục dịch vụ
              </span>
            </div>
            <h2 className="font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface tracking-tight">
              Giải Pháp Di Chuyển Hoàn Hảo Cho Mọi Mục Đích
            </h2>
            <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
              Lựa chọn dòng xe lý tưởng phù hợp với từng chuyến đi, lịch trình công tác quan trọng hoặc sự
              kiện trọng đại cần sự chỉn chu tuyệt đối.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenPrivateDriver()}
            className="hidden md:flex items-center gap-space-xs text-on-surface font-label-md text-label-md cursor-pointer hover:text-secondary transition-colors shrink-0"
          >
            <span>Tải catalogue dịch vụ trọn gói (PDF)</span>
            <span className="material-symbols-outlined text-[18px]">download</span>
          </button>
        </div>

        {/* 3 Tier Showcase Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter">
          {/* Service Card 1 */}
          <div className="group bg-surface-container-lowest rounded-2xl overflow-hidden shadow-[0_4px_20px_-2px_rgba(15,23,42,0.04)] hover:shadow-[0_16px_32px_-4px_rgba(15,23,42,0.08)] transition-all flex flex-col">
            <div className="relative h-64 overflow-hidden bg-surface-container">
              <img
                src={SERVICE_IMAGES[0]}
                alt="Xe Du Lịch & Gia Đình"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-space-md left-space-md">
                <span className="px-space-sm py-1 rounded-full backdrop-blur-md font-label-sm text-label-sm bg-primary-container text-white font-semibold">
                  4 – 16 chỗ • Tiết kiệm &amp; Tiện nghi
                </span>
              </div>
            </div>
            <div className="p-space-lg flex flex-col flex-1 justify-between">
              <div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface mb-space-xs group-hover:text-primary transition-colors">
                  Xe Du Lịch &amp; Gia Đình
                </h3>
                <p className="font-body-sm text-body-sm text-on-surface-variant mb-space-md leading-relaxed">
                  Tự do khám phá cùng người thân trên những dòng xe đa dụng, khoang hành lý rộng rãi, máy êm
                  tiết kiệm nhiên liệu tối ưu.
                </p>
                <ul className="flex flex-col gap-space-xs mb-space-lg">
                  <li className="flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface">
                    <span className="material-symbols-outlined text-secondary text-[18px]">check_circle</span>
                    <span>Thủ tục giao nhận xe nhanh trong 15 phút</span>
                  </li>
                  <li className="flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface">
                    <span className="material-symbols-outlined text-secondary text-[18px]">check_circle</span>
                    <span>Miễn phí hủy chuyến trước 24 giờ</span>
                  </li>
                  <li className="flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface">
                    <span className="material-symbols-outlined text-secondary text-[18px]">check_circle</span>
                    <span>Bảo dưỡng chính hãng định kỳ 5.000km</span>
                  </li>
                </ul>
              </div>
              <div className="pt-space-md flex items-center justify-between bg-surface-container-low/40 -mx-space-lg -mb-space-lg p-space-lg rounded-b-2xl">
                <div>
                  <span className="font-label-sm text-label-sm text-on-surface-variant block">
                    Giá niêm yết từ
                  </span>
                  <span className="font-title-lg text-title-lg text-on-surface font-bold">
                    800.000đ
                    <span className="font-body-sm text-body-sm text-on-surface-variant font-normal">
                      {" "}
                      /ngày
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onExploreCatalog({ rentalMode: "SELF_DRIVE" })}
                  className="inline-flex items-center gap-1 font-label-md text-label-md text-on-surface hover:text-secondary font-bold transition-colors cursor-pointer"
                >
                  <span>Khám phá 120+ xe</span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </button>
              </div>
            </div>
          </div>

          {/* Service Card 2 (VIP Luxury) */}
          <div className="group bg-surface-container-lowest rounded-2xl overflow-hidden shadow-[0_4px_20px_-2px_rgba(15,23,42,0.04)] hover:shadow-[0_16px_32px_-4px_rgba(15,23,42,0.08)] transition-all flex flex-col relative">
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-secondary-fixed via-secondary to-secondary-fixed" />
            <div className="relative h-64 overflow-hidden bg-surface-container">
              <img
                src={SERVICE_IMAGES[1]}
                alt="Xe Sang & Đưa Đón VIP"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-space-md left-space-md">
                <span className="px-space-sm py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm font-bold shadow-sm">
                  VIP Luxury • Kèm tài xế riêng
                </span>
              </div>
            </div>
            <div className="p-space-lg flex flex-col flex-1 justify-between">
              <div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface mb-space-xs group-hover:text-primary transition-colors">
                  Xe Sang &amp; Đưa Đón VIP
                </h3>
                <p className="font-body-sm text-body-sm text-on-surface-variant mb-space-md leading-relaxed">
                  Đẳng cấp vị thế doanh nhân, đón tiếp đối tác ngoại giao, chuyên gia cấp cao với đội ngũ tài
                  xế thông thạo ngoại ngữ, tác phong chuẩn mực.
                </p>
                <ul className="flex flex-col gap-space-xs mb-space-lg">
                  <li className="flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface">
                    <span className="material-symbols-outlined text-secondary text-[18px]">check_circle</span>
                    <span>Ghế thương gia massage đa chế độ, bàn làm việc</span>
                  </li>
                  <li className="flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface">
                    <span className="material-symbols-outlined text-secondary text-[18px]">check_circle</span>
                    <span>Wifi tốc độ cao, nước uống &amp; hương thơm cabin riêng</span>
                  </li>
                  <li className="flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface">
                    <span className="material-symbols-outlined text-secondary text-[18px]">check_circle</span>
                    <span>Cam kết bảo mật 100% danh tính và lịch trình di chuyển</span>
                  </li>
                </ul>
              </div>
              <div className="pt-space-md flex items-center justify-between bg-surface-container-low/40 -mx-space-lg -mb-space-lg p-space-lg rounded-b-2xl">
                <div>
                  <span className="font-label-sm text-label-sm text-on-surface-variant block">
                    Giá niêm yết từ
                  </span>
                  <span className="font-title-lg text-title-lg text-on-surface font-bold">
                    2.500.000đ
                    <span className="font-body-sm text-body-sm text-on-surface-variant font-normal">
                      {" "}
                      /ngày
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onExploreCatalog({ rentalMode: "WITH_DRIVER" })}
                  className="inline-flex items-center gap-1 font-label-md text-label-md text-secondary hover:text-on-secondary-fixed-variant font-bold transition-colors cursor-pointer"
                >
                  <span>Bộ sưu tập xe VIP</span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </button>
              </div>
            </div>
          </div>

          {/* Service Card 3 */}
          <div className="group bg-surface-container-lowest rounded-2xl overflow-hidden shadow-[0_4px_20px_-2px_rgba(15,23,42,0.04)] hover:shadow-[0_16px_32px_-4px_rgba(15,23,42,0.08)] transition-all flex flex-col">
            <div className="relative h-64 overflow-hidden bg-surface-container">
              <img
                src={SERVICE_IMAGES[2]}
                alt="Xe Sự Kiện & Cưới Hỏi"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-space-md left-space-md">
                <span className="px-space-sm py-1 rounded-full bg-surface-container-highest text-on-surface font-label-sm text-label-sm font-semibold">
                  Đoàn xe đồng bộ • Trang trí cao cấp
                </span>
              </div>
            </div>
            <div className="p-space-lg flex flex-col flex-1 justify-between">
              <div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface mb-space-xs group-hover:text-primary transition-colors">
                  Xe Sự Kiện &amp; Cưới Hỏi
                </h3>
                <p className="font-body-sm text-body-sm text-on-surface-variant mb-space-md leading-relaxed">
                  Tạo dấu ấn vương giả trong ngày trọng đại và sự kiện quy mô lớn với dàn siêu xe, xe mui trần
                  và đoàn xe đưa đón đại biểu đồng bộ.
                </p>
                <ul className="flex flex-col gap-space-xs mb-space-lg">
                  <li className="flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface">
                    <span className="material-symbols-outlined text-secondary text-[18px]">check_circle</span>
                    <span>Thiết kế hoa tươi nghệ thuật theo tone chủ đề tiệc</span>
                  </li>
                  <li className="flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface">
                    <span className="material-symbols-outlined text-secondary text-[18px]">check_circle</span>
                    <span>Điều phối viên giám sát lộ trình và canh giờ rước dâu</span>
                  </li>
                  <li className="flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface">
                    <span className="material-symbols-outlined text-secondary text-[18px]">check_circle</span>
                    <span>Đội hình xe nguyên bản đồng đều, biển số đẹp trang trọng</span>
                  </li>
                </ul>
              </div>
              <div className="pt-space-md flex items-center justify-between bg-surface-container-low/40 -mx-space-lg -mb-space-lg p-space-lg rounded-b-2xl">
                <div>
                  <span className="font-label-sm text-label-sm text-on-surface-variant block">
                    Giá niêm yết từ
                  </span>
                  <span className="font-title-lg text-title-lg text-on-surface font-bold">
                    3.200.000đ
                    <span className="font-body-sm text-body-sm text-on-surface-variant font-normal">
                      {" "}
                      /buổi
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPrivateDriver()}
                  className="inline-flex items-center gap-1 font-label-md text-label-md text-on-surface hover:text-secondary font-bold transition-colors cursor-pointer"
                >
                  <span>Đặt tài xế / Tư vấn</span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </button>
              </div>
            </div>
          </div>
        </div>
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
            Cam kết 100% hình ảnh thực tế, xe đời mới từ 2022 trở lên được khử khuẩn sinh học và kiểm định kỹ
            thuật 120 điểm tiêu chuẩn trước khi bàn giao.
          </p>

          {/* Filter Pills Bar */}
          <div className="flex flex-wrap items-center justify-center gap-space-xs mt-space-lg p-1.5 bg-surface-container-low rounded-2xl">
            {[
              { id: "ALL", label: `Tất cả xe (${vehicles.length || 48})` },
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
          {filteredFleet.map((vehicle, index) => {
            const img = vehicle.images?.[0]?.imageUrl || SHOWCASE_CAR_IMAGES[index % SHOWCASE_CAR_IMAGES.length];
            const badge = tierBadgeForVehicle(vehicle);
            const amenities = amenitiesForVehicle(vehicle, index);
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
                    <span className={`px-space-sm py-0.5 rounded-full font-label-sm text-label-sm shadow-sm ${badge.style}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="absolute top-space-sm right-space-sm px-space-sm py-0.5 rounded-full bg-surface-container-lowest/80 backdrop-blur-md flex items-center gap-1 font-label-sm text-label-sm text-on-surface">
                    <span className="material-symbols-outlined ms-fill text-[16px] text-secondary">star</span>
                    <span className="font-bold">{Number(vehicle.ratingAvg || 5).toFixed(1)}</span>
                    <span className="text-on-surface-variant">({vehicle.totalRentals || 142})</span>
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
                        <span>{vehicle.seats} Chỗ {Number(vehicle.dailyRate) >= 2_500_000 ? "VIP" : ""}</span>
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

                  <div className="pt-space-sm flex items-center justify-between">
                    <div>
                      <span className="font-label-sm text-label-sm text-on-surface-variant block">
                        Giá thuê ngày
                      </span>
                      <span className="font-title-lg text-title-lg text-on-surface font-bold">
                        {money(vehicle.dailyRate)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectVehicle(vehicle.id)}
                      className="px-space-md py-2 bg-primary-container text-white hover:bg-black rounded-xl font-label-md text-label-md transition-all shadow-sm cursor-pointer"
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

      {/* 4. BANNER NỔI BẬT MẢNG SỰ KIỆN & XE SANG (DARK SLATE CONTRAST SECTION) */}
      <section className="w-full bg-primary-container text-white py-24 my-8 relative overflow-hidden">
        <div className="absolute -right-32 -top-32 w-96 h-96 rounded-full bg-secondary/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-32 -bottom-32 w-96 h-96 rounded-full bg-surface-variant/10 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-gutter relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter items-center">
            {/* Left Column */}
            <div className="lg:col-span-6 flex flex-col gap-space-md">
              <div className="flex items-center gap-space-xs">
                <span className="w-8 h-[2px] bg-secondary-fixed" />
                <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary-fixed font-bold">
                  Dành cho doanh nghiệp &amp; sự kiện trọng đại
                </span>
              </div>
              <h2 className="font-headline-lg text-headline-lg-mobile md:text-headline-lg text-white tracking-tight leading-tight">
                Đối Tác Vận Chuyển Đẳng Cấp Đồng Hành Cùng Mọi Sự Kiện Quy Mô
              </h2>
              <p className="font-body-md text-body-md text-on-primary-container leading-relaxed">
                Từ hội nghị thượng đỉnh quốc tế, lễ đón tiếp ngoại giao, ra mắt dự án bất động sản đến đoàn
                rước dâu vương giả. GoRent Prestige mang đến giải pháp đoàn xe đồng bộ tối thượng với tiêu
                chuẩn khắt khe nhất tại Việt Nam.
              </p>

              {/* Core Commitments Bullet Points */}
              <div className="flex flex-col gap-space-sm my-space-xs">
                <div className="flex items-start gap-space-sm p-space-sm rounded-xl bg-surface-container-low/5 backdrop-blur-sm">
                  <span className="material-symbols-outlined text-secondary-fixed text-[22px] shrink-0">
                    check_circle
                  </span>
                  <div>
                    <h4 className="font-title-md text-title-md text-white font-semibold">
                      Đội ngũ tài xế chuẩn lễ tân quốc tế
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-primary-container">
                      Tác phong mặc vest lịch lãm, kỷ luật chuẩn xác từng phút, bảo mật danh tính khách hàng
                      tuyệt đối theo cam kết NDA.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-space-sm p-space-sm rounded-xl bg-surface-container-low/5 backdrop-blur-sm">
                  <span className="material-symbols-outlined text-secondary-fixed text-[22px] shrink-0">
                    check_circle
                  </span>
                  <div>
                    <h4 className="font-title-md text-title-md text-white font-semibold">
                      Dàn xe nguyên bản đời mới nhất
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-primary-container">
                      Màu sắc và thương hiệu đồng nhất (đen bóng obsidian hoặc trắng ngọc trai), biển số đẹp
                      trang trọng, không gắn logo dịch vụ.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-space-sm p-space-sm rounded-xl bg-surface-container-low/5 backdrop-blur-sm">
                  <span className="material-symbols-outlined text-secondary-fixed text-[22px] shrink-0">
                    check_circle
                  </span>
                  <div>
                    <h4 className="font-title-md text-title-md text-white font-semibold">
                      Hợp đồng pháp nhân &amp; Xuất VAT tức thì
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-primary-container">
                      Chứng từ hóa đơn điện tử hợp lệ, thanh toán linh hoạt, chính sách chiết khấu lũy tiến lên
                      đến 20% cho hợp đồng định kỳ.
                    </p>
                  </div>
                </div>
              </div>

              {/* Dual Call to Actions */}
              <div className="flex flex-wrap items-center gap-space-md pt-space-xs">
                <button
                  type="button"
                  onClick={() => onOpenPrivateDriver()}
                  className="px-space-lg py-space-sm bg-secondary-container hover:bg-secondary-fixed text-on-secondary-container rounded-xl font-label-md text-label-md font-bold transition-all shadow-[0_4px_20px_rgba(254,212,136,0.25)] flex items-center gap-space-xs cursor-pointer"
                >
                  <span>Nhận báo giá sự kiện ngay</span>
                  <span className="material-symbols-outlined text-[18px]">send</span>
                </button>
                <button
                  type="button"
                  onClick={() => onExploreCatalog({ rentalMode: "WITH_DRIVER" })}
                  className="px-space-lg py-space-sm bg-surface-container-low/10 hover:bg-surface-container-low/20 text-white rounded-xl font-label-md text-label-md font-semibold transition-all flex items-center gap-space-xs cursor-pointer"
                >
                  <span>Xem profile dự án đã thực hiện</span>
                  <span className="material-symbols-outlined text-[18px]">open_in_new</span>
                </button>
              </div>
            </div>

            {/* Right Column: Visual Showcase */}
            <div className="lg:col-span-6 relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl">
                <img
                  src={CORPORATE_BANNER_IMG}
                  alt="GoRent Prestige Fleet"
                  className="w-full h-[460px] object-cover"
                />
                <div className="absolute bottom-space-md left-space-md right-space-md p-space-md rounded-xl bg-primary-container/85 backdrop-blur-md flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="font-title-lg text-title-lg text-secondary-fixed font-bold">
                      120+ Sự kiện Cấp cao
                    </span>
                    <span className="font-body-sm text-body-sm text-on-primary-container">
                      Đã tổ chức trong năm 2023 - 2024
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-secondary-container/20 flex items-center justify-center text-secondary-fixed">
                      <span className="material-symbols-outlined text-[18px]">workspace_premium</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. CAM KẾT DỊCH VỤ & ĐÁNH GIÁ KHÁCH HÀNG */}
      <section className="w-full max-w-7xl mx-auto px-gutter py-16">
        {/* Section A: 4 Golden Commitments Grid */}
        <div className="mb-24">
          <div className="flex flex-col items-center text-center max-w-2xl mx-auto mb-space-xl">
            <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary font-bold mb-space-xs">
              Giá trị cốt lõi
            </span>
            <h2 className="font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface tracking-tight">
              4 Cam Kết Vàng Về Trải Nghiệm
            </h2>
            <p className="font-body-md text-body-md text-on-surface-variant">
              Quy trình vận hành tối ưu hoá, đảm bảo từng phút giây lăn bánh của khách hàng đều thư thái tuyệt
              đối.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter">
            {[
              {
                icon: "timer",
                title: "Thủ tục 5 phút",
                desc: "Nhận xe chỉ với CCCD gắn chip hoặc Hộ chiếu. Hỗ trợ xác thực danh tính điện tử (eKYC) và ký hợp đồng tại nhà trước khi nhận xe.",
                code: "01 / TỐC ĐỘ"
              },
              {
                icon: "security",
                title: "Bảo hiểm toàn diện",
                desc: "Toàn bộ phương tiện đều có gói bảo hiểm thân vỏ và trách nhiệm dân sự tối đa. Thủ tục xử lý bồi thường nhanh chóng, không phát sinh phụ phí vô lý.",
                code: "02 / AN TÂM"
              },
              {
                icon: "pin_drop",
                title: "Giao xe tận nơi miễn phí",
                desc: "Bàn giao xe sạch bóng tại sân bay, sảnh khách sạn hoặc tư gia nội thành trong vòng 30 - 60 phút theo đúng lịch hẹn đã xác nhận.",
                code: "03 / TIỆN NGHI"
              },
              {
                icon: "support_agent",
                title: "Hỗ trợ cứu hộ 24/7",
                desc: "Tổng đài trực chiến liên tục trên toàn quốc. Đội kỹ thuật ứng phó nhanh và phương án xe thay thế tương đương lập tức có mặt nếu phát sinh sự cố.",
                code: "04 / ĐỒNG HÀNH"
              }
            ].map((b) => (
              <div
                key={b.code}
                className="bg-surface-container-lowest rounded-2xl p-space-lg shadow-[0_4px_20px_-2px_rgba(15,23,42,0.04)] hover:shadow-[0_16px_32px_-4px_rgba(15,23,42,0.08)] transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="w-12 h-12 rounded-xl bg-surface-container-high flex items-center justify-center text-on-surface mb-space-md">
                    <span className="material-symbols-outlined text-[24px]">{b.icon}</span>
                  </div>
                  <h3 className="font-title-lg text-title-lg text-on-surface font-bold mb-space-xs">
                    {b.title}
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">{b.desc}</p>
                </div>
                <span className="font-label-sm text-label-sm text-secondary font-bold mt-space-md block">
                  {b.code}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Section B: Customer Testimonials */}
        <div>
          <div className="flex flex-col items-center text-center max-w-2xl mx-auto mb-space-xl">
            <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary font-bold mb-space-xs">
              Đánh giá khách hàng
            </span>
            <h2 className="font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface tracking-tight">
              Hơn 12.000 Chuyến Đi Hoàn Hảo
            </h2>
            <p className="font-body-md text-body-md text-on-surface-variant">
              Lắng nghe chia sẻ từ những doanh nhân, gia đình và các cặp đôi đã tin chọn GoRent Prestige.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter">
            {[
              {
                quote:
                  '"Gia đình mình thuê chiếc Carnival 7 chỗ đi Đà Lạt 4 ngày. Xe mới tinh thơm phức, nội thất ghế massage êm ru. Thủ tục nhận xe tại sân bay Liên Khương chỉ mất đúng 5 phút. Sẽ ủng hộ GoRent dài dài!"',
                initials: "MT",
                avatarStyle: "bg-surface-container-high text-on-surface",
                name: "Anh Minh Trí",
                role: "Doanh nhân • TP. Hồ Chí Minh"
              },
              {
                quote:
                  '"Đoàn 8 xe Mercedes S-Class phục vụ hội nghị đối tác cấp cao của tập đoàn đã hoàn thành xuất sắc. Tài xế rất đúng giờ, trang phục vest chỉn chu và thái độ phục vụ ngoại giao chuẩn mực. Rất đáng đồng tiền!"',
                initials: "TH",
                avatarStyle: "bg-secondary-fixed text-on-secondary-fixed",
                name: "Chị Thu Hằng",
                role: "Giám đốc Đối ngoại • Techcom Corp"
              },
              {
                quote:
                  '"Thuê xe hoa Porsche Panamera trắng cho ngày cưới của tụi mình. Hoa tươi thiết kế cực kỳ tinh tế, bác tài vui tính và luôn hỗ trợ cô dâu chú rể di chuyển váy áo nhiệt tình. Rất cảm ơn GoRent!"',
                initials: "LP",
                avatarStyle: "bg-surface-container-highest text-on-surface",
                name: "Hoàng Long & Mai Phương",
                role: "Khách hàng xe cưới • Hà Nội"
              }
            ].map((rev) => (
              <div
                key={rev.initials}
                className="bg-surface-container-lowest rounded-2xl p-space-lg shadow-[0_4px_20px_-2px_rgba(15,23,42,0.04)] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-1 text-secondary mb-space-sm">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <span key={s} className="material-symbols-outlined ms-fill text-[20px]">
                        star
                      </span>
                    ))}
                  </div>
                  <p className="font-body-md text-body-md text-on-surface italic leading-relaxed mb-space-lg">
                    {rev.quote}
                  </p>
                </div>
                <div className="flex items-center gap-space-sm pt-space-md">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center font-title-md text-title-md font-bold ${rev.avatarStyle}`}
                  >
                    {rev.initials}
                  </div>
                  <div className="flex flex-col">
                    <h4 className="font-title-md text-title-md text-on-surface font-bold">{rev.name}</h4>
                    <span className="font-body-sm text-body-sm text-on-surface-variant">{rev.role}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
