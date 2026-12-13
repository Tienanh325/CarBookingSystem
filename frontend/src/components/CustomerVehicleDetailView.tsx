import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AddressInput } from "./AddressInput";
import { Feedback } from "./LiveUI";
import { useResource } from "../services/live";
import { resolveVehicleGallery } from "../services/vehicleMedia";
import { money, type AvailableDriver, type Point, type RentalQuote, type Vehicle } from "../types";

const DEFAULT_AMENITIES = [
  { icon: "roofing", label: "Cửa sổ trời đôi Panorama" },
  { icon: "spa", label: "Ghế massage & làm mát" },
  { icon: "speaker", label: "Âm thanh Bose 12 loa vòm" },
  { icon: "tv", label: "Màn hình trần 17.3 inch" },
  { icon: "battery_charging_full", label: "Sạc không dây đa cổng" },
  { icon: "visibility", label: "Camera 360 & Điểm mù" }
];

type CustomerVehicleDetailViewProps = {
  detail: Vehicle | null | undefined;
  loading: boolean;
  error?: string;
  rentalMode: "SELF_DRIVE" | "WITH_DRIVER";
  onChangeRentalMode: (mode: "SELF_DRIVE" | "WITH_DRIVER") => void;
  preferredDriverId: string;
  onChangePreferredDriverId: (driverId: string) => void;
  pickupMethod: "SELF_PICKUP" | "DELIVERY";
  onChangePickupMethod: (method: "SELF_PICKUP" | "DELIVERY") => void;
  startAt: string;
  endAt: string;
  onChangeStartAt: (v: string) => void;
  onChangeEndAt: (v: string) => void;
  deliveryOriginPoint: Point | null;
  onChangeDeliveryOriginPoint: (p: Point | null) => void;
  deliveryPoint: Point | null;
  onChangeDeliveryPoint: (p: Point) => void;
  promotionCode: string;
  onChangePromotionCode: (v: string) => void;
  includeInsurance: boolean;
  onChangeIncludeInsurance: (v: boolean) => void;
  paymentMethod: "WALLET" | "VIETQR" | "CASH";
  onChangePaymentMethod: (m: "WALLET" | "VIETQR" | "CASH") => void;
  quote: RentalQuote | null;
  quoteBusy: boolean;
  onCalculateQuote: () => void;
  onBook: (e: FormEvent) => Promise<void>;
  bookBusy: boolean;
  onBack: () => void;
  onOpenKyc?: () => void;
};

type CalendarDay = {
  key: string;
  day: number;
  inMonth: boolean;
  busy: boolean;
  selected: boolean;
};

function buildMonthGrid(
  year: number,
  monthIndex: number,
  busyIntervals: { startAt: string; endAt: string }[],
  selectedStartMs: number,
  selectedEndMs: number
): CalendarDay[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startDow = (firstDay.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const prevMonthDays = new Date(year, monthIndex, 0).getDate();

  const cells: CalendarDay[] = [];
  for (let i = startDow - 1; i >= 0; i -= 1) {
    cells.push({
      key: `prev-${year}-${monthIndex}-${i}`,
      day: prevMonthDays - i,
      inMonth: false,
      busy: false,
      selected: false
    });
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    const dayStart = new Date(year, monthIndex, d, 0, 0, 0).getTime();
    const dayEnd = new Date(year, monthIndex, d, 23, 59, 59).getTime();
    const busy = busyIntervals.some((iv) => {
      const ivS = new Date(iv.startAt).getTime();
      const ivE = new Date(iv.endAt).getTime();
      return ivS <= dayEnd && ivE >= dayStart;
    });
    const selected =
      Number.isFinite(selectedStartMs) &&
      Number.isFinite(selectedEndMs) &&
      selectedStartMs <= dayEnd &&
      selectedEndMs >= dayStart;
    cells.push({
      key: `cur-${year}-${monthIndex}-${d}`,
      day: d,
      inMonth: true,
      busy,
      selected
    });
  }

  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    cells.push({
      key: `next-${year}-${monthIndex}-${nextDay}`,
      day: nextDay,
      inMonth: false,
      busy: false,
      selected: false
    });
    nextDay += 1;
  }
  return cells;
}

function formatViDateTime(localIso: string) {
  if (!localIso) return { date: "—", time: "—" };
  const [datePart, timePart = "08:00"] = localIso.split("T");
  const [y, m, d] = datePart.split("-");
  const hour = Number(timePart.slice(0, 2));
  const suffix = hour < 12 ? "Sáng" : hour < 18 ? "Chiều" : "Tối";
  return { date: `${d}/${m}/${y}`, time: `${timePart.slice(0, 5)} ${suffix}` };
}

export function CustomerVehicleDetailView({
  detail,
  loading,
  error,
  rentalMode,
  onChangeRentalMode,
  preferredDriverId,
  onChangePreferredDriverId,
  pickupMethod,
  onChangePickupMethod,
  startAt,
  endAt,
  onChangeStartAt,
  onChangeEndAt,
  deliveryOriginPoint,
  onChangeDeliveryOriginPoint,
  deliveryPoint,
  onChangeDeliveryPoint,
  promotionCode,
  onChangePromotionCode,
  includeInsurance,
  onChangeIncludeInsurance,
  paymentMethod,
  onChangePaymentMethod,
  quote,
  quoteBusy,
  onCalculateQuote,
  onBook,
  bookBusy,
  onBack,
  onOpenKyc
}: CustomerVehicleDetailViewProps) {
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [favorited, setFavorited] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(false);

  const gallery = useMemo(() => resolveVehicleGallery(detail), [detail]);

  useEffect(() => {
    setActivePhotoIndex(0);
  }, [detail?.id]);

  const startMs = useMemo(() => new Date(`${startAt}:00+07:00`).getTime(), [startAt]);
  const endMs = useMemo(() => new Date(`${endAt}:00+07:00`).getTime(), [endAt]);
  const durationDays = useMemo(() => {
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 1;
    return Number(((endMs - startMs) / 86_400_000).toFixed(1));
  }, [startMs, endMs]);

  const driverQuery = useMemo(() => {
    if (
      rentalMode !== "WITH_DRIVER" ||
      !Number.isFinite(startMs) ||
      !Number.isFinite(endMs) ||
      endMs <= startMs
    ) {
      return null;
    }
    const params = new URLSearchParams({
      pickupAt: new Date(startMs).toISOString(),
      returnAt: new Date(endMs).toISOString()
    });
    return `/drivers/available?${params.toString()}`;
  }, [rentalMode, startMs, endMs]);

  const driversRes = useResource<AvailableDriver[]>(driverQuery);
  const availableDrivers = useMemo(() => driversRes.data ?? [], [driversRes.data]);

  const calendarMonths = useMemo(() => {
    const anchor = Number.isFinite(startMs) ? new Date(startMs) : new Date();
    const y0 = anchor.getFullYear();
    const m0 = anchor.getMonth();
    const next = new Date(y0, m0 + 1, 1);
    const busy = detail?.busyIntervals ?? [];
    return [
      {
        label: `Tháng ${m0 + 1}, ${y0}`,
        tag: "Tháng hiện tại",
        days: buildMonthGrid(y0, m0, busy, startMs, endMs)
      },
      {
        label: `Tháng ${next.getMonth() + 1}, ${next.getFullYear()}`,
        tag: "Tháng tới",
        days: buildMonthGrid(next.getFullYear(), next.getMonth(), busy, startMs, endMs)
      }
    ];
  }, [detail?.busyIntervals, startMs, endMs]);

  if (loading && !detail) {
    return (
      <div className="max-w-7xl mx-auto px-4 lg:px-10 py-10">
        <Feedback loading={true} />
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="max-w-7xl mx-auto px-4 lg:px-10 py-10 space-y-4">
        <Feedback error={error} />
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-xl bg-surface-container text-on-surface font-label-md cursor-pointer"
        >
          ← Quay lại danh sách xe
        </button>
      </div>
    );
  }

  if (!detail) return null;

  const mainPhoto = gallery[activePhotoIndex] ?? gallery[0];
  const thumbs = gallery.slice(0, 4);
  const startFormatted = formatViDateTime(startAt);
  const endFormatted = formatViDateTime(endAt);

  const estBase = quote ? quote.baseRentalFee : Math.round(Number(detail.dailyRate) * durationDays);
  const estDriverFee = quote
    ? quote.driverFee
    : rentalMode === "WITH_DRIVER"
      ? Math.round(Number(detail.driverDailyRate || 500_000) * durationDays)
      : 0;
  const estDelivery = quote ? quote.deliveryFee : 0;
  const estDeliveryKm = quote ? quote.deliveryDistanceKm : 0;
  const estInsurance = quote ? quote.tripInsuranceFee : includeInsurance ? 120_000 : 0;
  const estDiscount = quote ? quote.discountAmount : 0;
  const estVat = quote
    ? quote.vatAmount
    : Math.round((estBase + estDriverFee + estDelivery + estInsurance - estDiscount) * 0.08);
  const estRentalTotal = quote
    ? quote.estimatedRentalTotal
    : estBase + estDriverFee + estDelivery + estInsurance - estDiscount + estVat;
  const securityDeposit = quote
    ? quote.securityDepositAmount
    : Number(detail.securityDepositAmount || 15_000_000);
  const totalPhase1 = estRentalTotal + securityDeposit;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 lg:px-10 py-6 space-y-8 bg-surface">
      {/* Top Breadcrumb & Actions (Stitch KH-04/05) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center flex-wrap gap-2 text-sm text-on-surface-variant"
        >
          <button
            type="button"
            onClick={onBack}
            className="hover:text-on-surface font-medium transition-colors cursor-pointer"
          >
            Tìm kiếm xe
          </button>
          <span className="material-symbols-outlined text-[16px]">chevron_right</span>
          <span>{detail.vehicleType.name}</span>
          <span className="material-symbols-outlined text-[16px]">chevron_right</span>
          <span className="text-on-surface font-semibold">
            {detail.brand} {detail.model} ({detail.year})
          </span>
        </nav>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (typeof navigator !== "undefined" && navigator.clipboard) {
                void navigator.clipboard.writeText(window.location.href);
              }
              setShareCopied(true);
              setTimeout(() => setShareCopied(false), 2000);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high transition-colors text-on-surface font-label-md text-label-md cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">share</span>
            <span>{shareCopied ? "Đã chép link" : "Chia sẻ"}</span>
          </button>
          <button
            type="button"
            onClick={() => setFavorited((f) => !f)}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high transition-colors text-error font-label-md text-label-md group cursor-pointer"
          >
            <span
              className={`material-symbols-outlined text-[18px] group-hover:scale-110 transition-transform ${
                favorited ? "ms-fill" : ""
              }`}
            >
              favorite
            </span>
            <span className="text-on-surface">{favorited ? "Đã thích" : "Yêu thích"}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN: 65% (8 of 12 cols) */}
        <div className="lg:col-span-8 space-y-10">
          {/* Vehicle Gallery Showcase */}
          <section className="space-y-3">
            <div className="relative w-full h-[360px] sm:h-[420px] rounded-2xl overflow-hidden shadow-md group">
              <img
                src={mainPhoto}
                alt={`${detail.brand} ${detail.model}`}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-on-background/60 via-transparent to-transparent pointer-events-none" />
              <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                <span className="px-3 py-1.5 rounded-full bg-surface-container-lowest/90 backdrop-blur-md font-label-sm text-label-sm text-secondary font-bold flex items-center gap-1.5 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-secondary" />
                  {detail.ownershipType === "PLATFORM" ? "GoRent PLATFORM" : "ĐỐI TÁC VERIFIED"}
                </span>
                <span className="px-3 py-1.5 rounded-full bg-primary/80 backdrop-blur-md font-label-sm text-label-sm text-on-primary flex items-center gap-1.5 shadow-sm">
                  <span className="material-symbols-outlined text-[16px] text-secondary-fixed">
                    verified_user
                  </span>
                  Bảo hiểm hai chiều toàn diện
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowGalleryModal(true)}
                className="absolute bottom-4 right-4 px-4 py-2.5 rounded-xl bg-surface-container-lowest/90 hover:bg-surface-container-lowest text-on-surface backdrop-blur-md shadow-lg font-label-md text-label-md flex items-center gap-2 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">photo_library</span>
                <span>{gallery.length > 1 ? `Xem toàn bộ ${gallery.length} ảnh` : "Xem ảnh xe"}</span>
              </button>
            </div>

            {/* Gallery Thumbnails (only show when vehicle has multiple photos of the same vehicle) */}
            {thumbs.length > 1 && (
              <div className="grid grid-cols-4 gap-3">
                {thumbs.map((url, idx) => (
                  <button
                    key={url + idx}
                    type="button"
                    onClick={() => setActivePhotoIndex(idx)}
                    className={`relative h-24 rounded-xl overflow-hidden shadow-sm cursor-pointer group ${
                      activePhotoIndex === idx ? "ring-2 ring-secondary" : ""
                    }`}
                  >
                    <img
                      src={url}
                      alt={`Góc ảnh ${idx + 1}`}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-primary/10 group-hover:bg-transparent transition-colors" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Vehicle Title & Status Bar */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">
                  {detail.brand} {detail.model} ({detail.year})
                </h1>
                <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                  {detail.description ||
                    `${detail.vehicleType.name} sang trọng • Biển số ${detail.plateNumber} • Tối ưu trải nghiệm thương gia & đại gia đình`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-fixed/50 text-on-secondary-fixed font-label-md text-label-md">
                <span className="material-symbols-outlined ms-fill text-[18px] text-secondary">star</span>
                <span className="font-bold">{Number(detail.ratingAvg || 4.95).toFixed(2)}</span>
                <span className="text-on-surface-variant font-normal">
                  ({detail.totalRentals || 210} chuyến hoàn tất)
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-on-surface-variant font-body-sm text-body-sm">
                <span className="material-symbols-outlined text-[18px] text-secondary">verified</span>
                <span>Được bảo dưỡng định kỳ chính hãng {detail.brand}</span>
              </div>
              <div className="flex items-center gap-1.5 text-on-surface-variant font-body-sm text-body-sm">
                <span className="material-symbols-outlined text-[18px] text-secondary">clean_hands</span>
                <span>Khử khuẩn nano bạc trước mỗi chuyến</span>
              </div>
            </div>
          </section>

          {/* Technical Specification Matrix Cards */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title-lg text-title-lg text-on-surface">Thông số kỹ thuật vận hành</h2>
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                Phiên bản cao cấp nhất
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              <div className="p-4 rounded-2xl bg-surface-container-lowest shadow-sm flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-secondary text-[22px]">
                    airline_seat_recline_extra
                  </span>
                </div>
                <div>
                  <span className="block font-label-sm text-label-sm text-on-surface-variant">
                    Cấu hình chỗ
                  </span>
                  <span className="font-title-md text-title-md text-on-surface font-semibold">
                    {detail.seats} chỗ VIP
                  </span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">
                    Không gian rộng rãi tiện nghi
                  </span>
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-surface-container-lowest shadow-sm flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-secondary text-[22px]">
                    auto_transmission
                  </span>
                </div>
                <div>
                  <span className="block font-label-sm text-label-sm text-on-surface-variant">Hộp số</span>
                  <span className="font-title-md text-title-md text-on-surface font-semibold">
                    {detail.transmission === "MANUAL" ? "Số sàn 6 cấp" : "Tự động 8 cấp"}
                  </span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">
                    Chuyển số êm mượt
                  </span>
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-surface-container-lowest shadow-sm flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-secondary text-[22px]">speed</span>
                </div>
                <div>
                  <span className="block font-label-sm text-label-sm text-on-surface-variant">
                    Năm sản xuất &amp; Màu
                  </span>
                  <span className="font-title-md text-title-md text-on-surface font-semibold">
                    Đời {detail.year} • {detail.color || "Đen ánh kim"}
                  </span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">
                    Hạng {detail.vehicleType.requiredLicenseClass}
                  </span>
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-surface-container-lowest shadow-sm flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-secondary text-[22px]">
                    local_gas_station
                  </span>
                </div>
                <div>
                  <span className="block font-label-sm text-label-sm text-on-surface-variant">
                    Nhiên liệu
                  </span>
                  <span className="font-title-md text-title-md text-on-surface font-semibold">
                    {detail.fuelType === "ELECTRIC"
                      ? "Thuần điện EV"
                      : detail.fuelType === "DIESEL"
                        ? "Dầu Diesel"
                        : "Xăng không chì"}
                  </span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">
                    Hỗn hợp đô thị - cao tốc
                  </span>
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-surface-container-lowest shadow-sm flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-secondary text-[22px]">
                    social_distance
                  </span>
                </div>
                <div>
                  <span className="block font-label-sm text-label-sm text-on-surface-variant">
                    Giới hạn di chuyển
                  </span>
                  <span className="font-title-md text-title-md text-on-surface font-semibold">
                    {detail.dailyKmLimit ?? 350} km / ngày
                  </span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">
                    Thoải mái xuyên tỉnh
                  </span>
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-surface-container-lowest shadow-sm flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-secondary text-[22px]">add_road</span>
                </div>
                <div>
                  <span className="block font-label-sm text-label-sm text-on-surface-variant">
                    Phụ phí vượt hạn
                  </span>
                  <span className="font-title-md text-title-md text-on-surface font-semibold">
                    {money(detail.overageFeePerKm || 4000)} / km
                  </span>
                  <span className="block font-body-sm text-body-sm text-on-surface-variant">
                    Tính theo đối soát GPS
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Highlight Amenities */}
          <section className="space-y-4">
            <h2 className="font-title-lg text-title-lg text-on-surface">Tiện nghi thương gia nổi bật</h2>
            <div className="p-6 rounded-2xl bg-surface-container-lowest shadow-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-y-4 gap-x-6">
                {DEFAULT_AMENITIES.map((a, idx) => (
                  <div key={a.label} className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center text-secondary shrink-0">
                      <span className="material-symbols-outlined text-[20px]">{a.icon}</span>
                    </span>
                    <span className="font-body-md text-body-md text-on-surface">
                      {detail.features?.[idx] || a.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Availability Calendar View */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-title-lg text-title-lg text-on-surface">
                  Lịch kiểm tra tính khả dụng của xe
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  Xe đang được điều phối theo thời gian thực tại {detail.pickupAddress}
                </p>
              </div>
              <div className="flex items-center gap-3 font-label-sm text-label-sm">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-surface-container-high" />
                  <span className="text-on-surface-variant">Đã đặt</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-surface-container-lowest ring-1 ring-secondary" />
                  <span className="text-on-surface-variant">Còn trống</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-secondary-fixed" />
                  <span className="text-secondary font-bold">Bạn đang chọn</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {calendarMonths.map((cal) => (
                <div
                  key={cal.label}
                  className="p-5 rounded-2xl bg-surface-container-lowest shadow-sm space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-title-md text-title-md text-on-surface font-semibold">
                      {cal.label}
                    </span>
                    <span className="font-label-sm text-label-sm px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant">
                      {cal.tag}
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center font-label-sm text-label-sm text-on-surface-variant mb-1">
                    <span>T2</span>
                    <span>T3</span>
                    <span>T4</span>
                    <span>T5</span>
                    <span>T6</span>
                    <span>T7</span>
                    <span>CN</span>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center font-body-sm text-body-sm">
                    {cal.days.map((c) => {
                      if (!c.inMonth) {
                        return (
                          <span key={c.key} className="p-2 text-outline-variant">
                            {c.day}
                          </span>
                        );
                      }
                      if (c.busy) {
                        return (
                          <span
                            key={c.key}
                            className="p-2 rounded-lg bg-surface-container text-outline line-through"
                          >
                            {c.day}
                          </span>
                        );
                      }
                      if (c.selected) {
                        return (
                          <span
                            key={c.key}
                            className="p-2 rounded-lg bg-secondary-fixed text-on-secondary-fixed font-bold shadow-sm"
                          >
                            {c.day}
                          </span>
                        );
                      }
                      return (
                        <span key={c.key} className="p-2 rounded-lg text-on-surface-variant">
                          {c.day}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Cancellation & Deposit Refund Policy */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-secondary text-[24px]">policy</span>
              <h2 className="font-title-lg text-title-lg text-on-surface">
                Chính sách hủy đơn &amp; Hoàn tiền cọc
              </h2>
            </div>
            <div className="p-6 rounded-2xl bg-surface-container-lowest shadow-sm space-y-4">
              <div className="relative pl-6 space-y-6 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-surface-container">
                <div className="relative">
                  <span className="absolute -left-[27px] top-1.5 w-3.5 h-3.5 rounded-full bg-secondary" />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="font-title-md text-title-md text-on-surface font-semibold">
                      Trước 48 giờ khởi hành
                    </span>
                    <span className="inline-flex px-2.5 py-0.5 rounded-full bg-surface-container font-label-sm text-label-sm text-secondary font-bold">
                      Miễn phí 100%
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                    Hoàn trả toàn bộ 100% tiền cọc và chi phí đã thanh toán tự động về tài khoản nguồn trong 2
                    giờ làm việc.
                  </p>
                </div>

                <div className="relative">
                  <span className="absolute -left-[27px] top-1.5 w-3.5 h-3.5 rounded-full bg-secondary-fixed-dim" />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="font-title-md text-title-md text-on-surface font-semibold">
                      Từ 24 giờ đến 48 giờ trước giờ nhận xe
                    </span>
                    <span className="inline-flex px-2.5 py-0.5 rounded-full bg-surface-container font-label-sm text-label-sm text-on-surface font-bold">
                      Phí hủy 30% cọc
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                    Khách hàng chịu phí quản trị 30% trên số tiền cọc; 70% còn lại được hoàn trả tự động vào
                    ví GoRent.
                  </p>
                </div>

                <div className="relative">
                  <span className="absolute -left-[27px] top-1.5 w-3.5 h-3.5 rounded-full bg-error" />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="font-title-md text-title-md text-on-surface font-semibold">
                      Trong vòng 24 giờ trước giờ nhận xe
                    </span>
                    <span className="inline-flex px-2.5 py-0.5 rounded-full bg-error-container font-label-sm text-label-sm text-error font-bold">
                      Không hoàn tiền cọc
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                    Do xe đã được chuẩn bị, rửa xe và giữ lịch riêng cho quý khách, đơn hủy trong 24 giờ sẽ
                    không áp dụng hoàn cọc.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Customer Reviews */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-title-lg text-title-lg text-on-surface">
                  Đánh giá thực tế từ khách thuê
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  Tổng hợp đánh giá được xác thực sau khi hoàn thành chuyến đi
                </p>
              </div>
              <span className="font-label-md text-label-md text-secondary flex items-center gap-1">
                <span>Xem tất cả ({detail.totalRentals || 210})</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  date: "08/10/2024",
                  quote:
                    '"Xe cực kỳ mới và thơm mùi tinh dầu tự nhiên. Cả đoàn 6 người đi Hồ Tràm ai cũng khen hàng ghế thương gia êm ái, cách âm vượt trội."',
                  initials: "LN",
                  name: "Lê Nhật Nam",
                  role: "Khách doanh nghiệp VIP",
                  avatarClass: "bg-primary text-on-primary"
                },
                {
                  date: "28/09/2024",
                  quote:
                    '"Dịch vụ giao nhận xe tận nơi ở Quận 1 rất đúng giờ, nhân viên kiểm tra bàn giao xe bằng app chi tiết, không lo cọ quẹt phát sinh tranh cãi."',
                  initials: "TM",
                  name: "Trần Mai Anh",
                  role: "Thuê xe gia đình",
                  avatarClass: "bg-secondary text-on-secondary"
                },
                {
                  date: "15/09/2024",
                  quote:
                    '"Xe sạch bóng từ trong ra ngoài. Động cơ êm ru bốc mượt trên cao tốc Long Thành - Dầu Giây. Sẽ tiếp tục ủng hộ GoRent cho chuyến tới."',
                  initials: "HQ",
                  name: "Hoàng Quốc Đạt",
                  role: "Khách hàng thân thiết",
                  avatarClass: "bg-surface-container-highest text-on-surface"
                }
              ].map((rev) => (
                <div
                  key={rev.name}
                  className="p-5 rounded-2xl bg-surface-container-lowest shadow-sm flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex text-secondary text-[16px]">
                        {[0, 1, 2, 3, 4].map((s) => (
                          <span key={s} className="material-symbols-outlined ms-fill text-[16px]">
                            star
                          </span>
                        ))}
                      </div>
                      <span className="font-label-sm text-label-sm text-on-surface-variant">{rev.date}</span>
                    </div>
                    <p className="font-body-md text-body-md text-on-surface leading-relaxed">{rev.quote}</p>
                  </div>
                  <div className="flex items-center gap-3 pt-2">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-[13px] ${rev.avatarClass}`}
                    >
                      {rev.initials}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-title-md text-body-md font-semibold text-on-surface truncate">
                        {rev.name}
                      </h4>
                      <span className="font-label-sm text-label-sm text-on-surface-variant">{rev.role}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: 35% Sticky Booking Card (4 of 12 cols) */}
        <form onSubmit={onBook} className="lg:col-span-4 lg:sticky lg:top-24">
          <div
            className="rounded-3xl bg-surface-container-lowest p-6 shadow-xl relative overflow-hidden space-y-6"
            style={{
              boxShadow: "0 16px 36px -4px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(197, 160, 89, 0.35)"
            }}
          >
            {/* Top Gold Trim Gradient */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-secondary-fixed via-secondary to-secondary-container" />

            {/* Rental Mode Tabs */}
            <div className="space-y-2">
              <span className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                Hình thức thuê xe
              </span>
              <div className="grid grid-cols-2 p-1 rounded-2xl bg-surface-container">
                <button
                  type="button"
                  onClick={() => onChangeRentalMode("SELF_DRIVE")}
                  className={`py-2.5 rounded-xl font-label-md text-label-md transition-all text-center cursor-pointer ${
                    rentalMode === "SELF_DRIVE"
                      ? "bg-surface-container-lowest text-on-surface shadow-sm font-bold"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Tự lái
                </button>
                <button
                  type="button"
                  onClick={() => onChangeRentalMode("WITH_DRIVER")}
                  className={`py-2.5 rounded-xl font-label-md text-label-md transition-all text-center cursor-pointer ${
                    rentalMode === "WITH_DRIVER"
                      ? "bg-surface-container-lowest text-on-surface shadow-sm font-bold"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  Có tài xế riêng
                </button>
              </div>
            </div>

            {/* Auto-opened Driver Picker when booking WITH_DRIVER */}
            {rentalMode === "WITH_DRIVER" && (
              <div className="p-4 rounded-2xl bg-surface-container-low space-y-3 border border-secondary/30">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-secondary text-[18px]">badge</span>
                    <span className="font-label-sm text-label-sm text-on-surface font-bold uppercase tracking-wider">
                      Chọn tài xế phục vụ
                    </span>
                  </div>
                  <span className="text-[11px] text-secondary font-semibold">
                    {driversRes.loading ? "Đang tải..." : `${availableDrivers.length} tài xế sẵn sàng`}
                  </span>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                  <label
                    className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-colors ${
                      preferredDriverId === ""
                        ? "bg-surface-container-lowest ring-1 ring-secondary shadow-sm"
                        : "bg-surface-container-lowest/60 hover:bg-surface-container-lowest"
                    }`}
                  >
                    <input
                      type="radio"
                      name="preferred_driver"
                      checked={preferredDriverId === ""}
                      onChange={() => onChangePreferredDriverId("")}
                      className="w-4 h-4 accent-primary shrink-0"
                    />
                    <div className="w-9 h-9 rounded-full bg-primary text-secondary-fixed flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-on-surface">
                        GoRent tự điều phối tài xế gần nhất
                      </span>
                      <span className="block text-[11px] text-on-surface-variant">
                        Ưu tiên tài xế 5 sao rảnh lịch đúng giờ nhận xe
                      </span>
                    </div>
                  </label>

                  {availableDrivers.map((drv) => {
                    const selected = preferredDriverId === drv.id;
                    const initials = drv.user.fullName
                      .trim()
                      .split(/\s+/)
                      .slice(-2)
                      .map((w) => w[0] ?? "")
                      .join("")
                      .toUpperCase();
                    return (
                      <label
                        key={drv.id}
                        className={`flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-colors ${
                          selected
                            ? "bg-surface-container-lowest ring-1 ring-secondary shadow-sm"
                            : "bg-surface-container-lowest/60 hover:bg-surface-container-lowest"
                        }`}
                      >
                        <input
                          type="radio"
                          name="preferred_driver"
                          checked={selected}
                          onChange={() => onChangePreferredDriverId(drv.id)}
                          className="w-4 h-4 accent-primary shrink-0"
                        />
                        <div className="w-9 h-9 rounded-full bg-secondary-fixed text-on-secondary-fixed font-bold text-xs flex items-center justify-center shrink-0">
                          {initials || "TX"}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-on-surface truncate">
                              {drv.user.fullName}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-secondary shrink-0">
                              <span className="material-symbols-outlined ms-fill text-[13px]">star</span>
                              {Number(drv.ratingAvg || 4.9).toFixed(1)}
                            </span>
                          </div>
                          <span className="block text-[11px] text-on-surface-variant truncate">
                            Bằng {drv.licenseClass} · {drv.experienceYears || 3} năm KN ·{" "}
                            {drv.totalRentals || 0} chuyến
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Schedule Selector Card */}
            <div className="p-4 rounded-2xl bg-surface-container-low space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                  Thời gian hành trình
                </span>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-secondary-fixed/60 text-secondary font-label-sm text-label-sm font-bold">
                    Tổng {quote ? quote.duration.billableDays : durationDays} ngày
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingSchedule((v) => !v)}
                    className="text-[11px] font-bold text-secondary hover:underline cursor-pointer"
                  >
                    {editingSchedule ? "Xong" : "Sửa"}
                  </button>
                </div>
              </div>

              {editingSchedule ? (
                <div className="space-y-2">
                  <div>
                    <span className="block text-[10px] font-bold text-on-surface-variant uppercase mb-1">
                      Nhận xe
                    </span>
                    <input
                      type="datetime-local"
                      value={startAt}
                      onChange={(e) => onChangeStartAt(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest text-xs text-on-surface"
                    />
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold text-on-surface-variant uppercase mb-1">
                      Trả xe
                    </span>
                    <input
                      type="datetime-local"
                      value={endAt}
                      onChange={(e) => onChangeEndAt(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest text-xs text-on-surface"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-left">
                  <button
                    type="button"
                    onClick={() => setEditingSchedule(true)}
                    className="p-2.5 rounded-xl bg-surface-container-lowest text-left cursor-pointer hover:ring-1 hover:ring-secondary/40"
                  >
                    <span className="block font-label-sm text-label-sm text-on-surface-variant">Nhận xe</span>
                    <span className="font-title-md text-title-md text-on-surface font-semibold block">
                      {startFormatted.date}
                    </span>
                    <span className="font-body-sm text-body-sm text-secondary font-medium">
                      {startFormatted.time}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSchedule(true)}
                    className="p-2.5 rounded-xl bg-surface-container-lowest text-left cursor-pointer hover:ring-1 hover:ring-secondary/40"
                  >
                    <span className="block font-label-sm text-label-sm text-on-surface-variant">Trả xe</span>
                    <span className="font-title-md text-title-md text-on-surface font-semibold block">
                      {endFormatted.date}
                    </span>
                    <span className="font-body-sm text-body-sm text-secondary font-medium">
                      {endFormatted.time}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Delivery Mode Radio Option */}
            <div className="space-y-2.5">
              <span className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                Phương thức nhận xe
              </span>
              <label
                className={`flex items-center justify-between p-3.5 rounded-xl cursor-pointer transition-colors ${
                  pickupMethod === "SELF_PICKUP"
                    ? "bg-surface-container-lowest ring-1 ring-secondary shadow-sm"
                    : "bg-surface-container-low hover:bg-surface-container"
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="delivery_method"
                    checked={pickupMethod === "SELF_PICKUP"}
                    onChange={() => onChangePickupMethod("SELF_PICKUP")}
                    className="w-4 h-4 text-primary focus:ring-0 accent-primary"
                  />
                  <div>
                    <span className="block font-label-md text-label-md text-on-surface">
                      Nhận tại trạm GoRent
                    </span>
                    <span className="block font-body-sm text-body-sm text-on-surface-variant truncate max-w-[175px]">
                      {detail.pickupAddress}
                    </span>
                  </div>
                </div>
                <span className="font-label-sm text-label-sm px-2 py-0.5 rounded-full bg-surface-container-highest text-on-surface">
                  Miễn phí
                </span>
              </label>

              <label
                className={`flex items-center justify-between p-3.5 rounded-xl cursor-pointer transition-colors ${
                  pickupMethod === "DELIVERY"
                    ? "bg-surface-container-lowest ring-1 ring-secondary shadow-sm"
                    : "bg-surface-container-low hover:bg-surface-container"
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="delivery_method"
                    checked={pickupMethod === "DELIVERY"}
                    onChange={() => onChangePickupMethod("DELIVERY")}
                    disabled={!detail.supportsDelivery}
                    className="w-4 h-4 text-primary focus:ring-0 accent-primary"
                  />
                  <div>
                    <span className="block font-label-md text-label-md text-on-surface font-semibold">
                      Giao xe tận nơi
                    </span>
                    <span className="block font-body-sm text-body-sm text-on-surface-variant truncate max-w-[175px]">
                      {deliveryPoint?.address || "Khu vực Quận 1, TP. Hồ Chí Minh"}
                    </span>
                  </div>
                </div>
                <span className="font-label-md text-label-md text-on-surface font-bold">
                  +{money(estDelivery)}
                </span>
              </label>

              {pickupMethod === "DELIVERY" && (
                <div className="pt-2 space-y-3 rounded-xl bg-surface-container-low p-3 border border-outline-variant/30">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label-sm text-xs font-bold uppercase tracking-wider text-on-surface">
                      Tính phí giao xe theo km (2 vị trí)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeDeliveryOriginPoint({
                          address: detail.pickupAddress,
                          lat: Number(detail.pickupLat),
                          lng: Number(detail.pickupLng)
                        })
                      }
                      className="text-[11px] font-semibold text-secondary hover:underline cursor-pointer"
                    >
                      Mặc định bãi xe
                    </button>
                  </div>

                  <AddressInput
                    label="1. Vị trí lấy xe để giao cho khách"
                    value={
                      deliveryOriginPoint ?? {
                        address: detail.pickupAddress,
                        lat: Number(detail.pickupLat),
                        lng: Number(detail.pickupLng)
                      }
                    }
                    onChange={(pt) => onChangeDeliveryOriginPoint(pt)}
                    placeholder="Nhập địa chỉ bãi xe / điểm xuất phát..."
                    allowCoordinates
                    required
                  />

                  <AddressInput
                    label="2. Vị trí giao xe cho khách"
                    value={deliveryPoint}
                    onChange={(pt) => {
                      onChangeDeliveryPoint(pt ?? { address: "" });
                    }}
                    placeholder="Nhập địa chỉ giao xe (VD: Sân bay Tân Sơn Nhất, Quận 7...)"
                    allowCoordinates
                    required
                  />

                  <div className="rounded-lg bg-surface-container-lowest px-3 py-2 text-xs space-y-1">
                    <div className="flex items-center justify-between text-on-surface-variant">
                      <span>Khoảng cách 2 địa điểm</span>
                      <strong className="text-on-surface font-mono">{estDeliveryKm} km</strong>
                    </div>
                    <div className="flex items-center justify-between text-on-surface-variant">
                      <span>Đơn giá giao xe</span>
                      <strong className="text-on-surface">{money(detail.deliveryFeePerKm)}/km</strong>
                    </div>
                    <div className="flex items-center justify-between border-t border-outline-variant/20 pt-1 text-on-surface">
                      <span className="font-semibold">Tiền giao xe ({estDeliveryKm} km)</span>
                      <strong className="text-secondary font-bold">{money(estDelivery)}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Promo, Insurance & Payment Method */}
            <div className="space-y-3 pt-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promotionCode}
                  onChange={(e) => onChangePromotionCode(e.target.value)}
                  placeholder="Mã ưu đãi (VD: PRESTIGE10)"
                  className="flex-1 px-3 py-2 rounded-xl bg-surface-container-low text-xs text-on-surface"
                />
                <button
                  type="button"
                  disabled={quoteBusy}
                  onClick={onCalculateQuote}
                  className="px-3 py-2 rounded-xl bg-surface-container text-on-surface font-bold text-xs hover:bg-surface-container-high cursor-pointer"
                >
                  {quoteBusy ? "Đang tính..." : "Áp dụng"}
                </button>
              </div>

              <label className="flex items-center justify-between text-xs text-on-surface-variant cursor-pointer">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeInsurance}
                    onChange={(e) => onChangeIncludeInsurance(e.target.checked)}
                    className="accent-primary rounded"
                  />
                  Bảo hiểm chuyến đi toàn diện MIC
                </span>
                <span className="font-semibold text-on-surface">{money(estInsurance)}</span>
              </label>

              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                {[
                  { id: "VIETQR" as const, label: "VietQR 24/7" },
                  { id: "WALLET" as const, label: "Ví GoRent" },
                  { id: "CASH" as const, label: "Tiền mặt" }
                ].map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => onChangePaymentMethod(pm.id)}
                    className={`py-2 px-2 rounded-lg font-bold transition-all cursor-pointer ${
                      paymentMethod === pm.id
                        ? "bg-primary text-secondary-fixed"
                        : "bg-surface-container-low text-on-surface-variant"
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Transparent Fee Breakdown Matrix */}
            <div className="space-y-3 pt-2">
              <span className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                Chi tiết bóc tách chi phí
              </span>
              <div className="space-y-2 font-body-md text-body-md text-on-surface-variant">
                <div className="flex items-center justify-between">
                  <span>
                    Đơn giá thuê ({quote ? quote.duration.billableDays : durationDays} ngày ×{" "}
                    {money(detail.dailyRate)})
                  </span>
                  <span className="text-on-surface font-medium">{money(estBase)}</span>
                </div>
                {estDriverFee > 0 && (
                  <div className="flex items-center justify-between">
                    <span>Phí tài xế riêng kèm xe</span>
                    <span className="text-on-surface font-medium">{money(estDriverFee)}</span>
                  </div>
                )}
                {estDelivery > 0 && (
                  <div className="flex items-center justify-between">
                    <span>
                      Phí giao xe tận nơi ({estDeliveryKm} km × {money(detail.deliveryFeePerKm)})
                    </span>
                    <span className="text-on-surface font-medium">{money(estDelivery)}</span>
                  </div>
                )}
                {estDiscount > 0 && (
                  <div className="flex items-center justify-between text-secondary">
                    <div className="flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px]">sell</span>
                      <span>Mã ưu đãi ({promotionCode.toUpperCase() || "GORENTFIRST"})</span>
                    </div>
                    <span className="font-semibold">-{money(estDiscount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span>Thuế giá trị gia tăng (VAT 8%)</span>
                  <span className="text-on-surface font-medium">{money(estVat)}</span>
                </div>
              </div>

              {/* Distinct Security Deposit Box */}
              <div className="p-3.5 rounded-xl bg-surface-container space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-secondary text-[18px]">lock</span>
                    <span className="font-title-md text-body-md text-on-surface font-semibold">
                      Tiền cọc đảm bảo trách nhiệm
                    </span>
                  </div>
                  <span className="font-title-md text-title-md text-on-surface font-bold">
                    {money(securityDeposit)}
                  </span>
                </div>
                <p className="font-body-sm text-[12px] text-on-surface-variant leading-relaxed">
                  Hoàn trả 100% tự động vào ví hoặc tài khoản ngân hàng sau khi bàn giao xe và đối soát xăng
                  xe / biên bản phạt nguội.
                </p>
              </div>

              {/* Total Payment Phase 1 */}
              <div className="p-4 rounded-xl bg-surface-container-high space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <span className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Tổng thanh toán đợt 1
                    </span>
                    <span className="font-body-sm text-[12px] text-secondary font-medium">
                      (Đã gồm {money(securityDeposit)} cọc hoàn lại)
                    </span>
                  </div>
                  <span className="font-headline-sm text-headline-sm text-on-surface font-bold">
                    {money(totalPhase1)}
                  </span>
                </div>
              </div>
            </div>

            {/* KYC Requirement Warning */}
            <div className="p-3 rounded-xl bg-secondary-fixed/30 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-secondary text-[18px] shrink-0 mt-0.5">
                badge
              </span>
              <div className="font-body-sm text-body-sm text-on-surface">
                <span>
                  {rentalMode === "WITH_DRIVER"
                    ? "Thuê kèm tài xế riêng — chỉ cần CCCD gắn chip (Đã KYC), không yêu cầu bằng lái."
                    : `Yêu cầu Bằng lái xe ${detail.vehicleType.requiredLicenseClass} & CCCD gắn chip (Đã KYC).`}
                </span>
                {onOpenKyc && (
                  <button
                    type="button"
                    onClick={onOpenKyc}
                    className="inline-block font-semibold text-secondary hover:underline ml-1 cursor-pointer"
                  >
                    Kiểm tra trạng thái KYC
                  </button>
                )}
              </div>
            </div>

            {/* Primary Luxury Action Button */}
            <div className="space-y-3">
              <button
                type="submit"
                disabled={bookBusy}
                className="w-full py-4 px-6 rounded-2xl bg-primary hover:bg-inverse-surface transition-all duration-300 shadow-xl flex items-center justify-center gap-3 group cursor-pointer disabled:opacity-60"
              >
                <span className="font-title-lg text-title-lg text-secondary-fixed font-bold tracking-tight">
                  {bookBusy ? "Đang xử lý đặt xe..." : "Đặt xe & Đóng cọc ngay"}
                </span>
                <span className="material-symbols-outlined text-secondary-fixed text-[20px] group-hover:translate-x-1 transition-transform">
                  arrow_forward
                </span>
              </button>

              {/* Trust Micro-Badges */}
              <div className="flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm pt-1 px-1">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-secondary">history</span>
                  <span>Hoàn cọc trong 24h</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-secondary">support_agent</span>
                  <span>Cứu hộ 24/7 toàn quốc</span>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>

      {/* Gallery Lightbox Modal */}
      {showGalleryModal && (
        <div className="fixed inset-0 z-50 bg-primary/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-3xl max-w-4xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-title-lg text-title-lg font-bold text-on-surface">
                Thư viện hình ảnh — {detail.brand} {detail.model} ({detail.year})
              </h3>
              <button
                type="button"
                onClick={() => setShowGalleryModal(false)}
                className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {gallery.map((imgUrl, idx) => (
                <img
                  key={imgUrl + idx}
                  src={imgUrl}
                  alt={`Ảnh xe ${idx + 1}`}
                  className="w-full h-56 object-cover rounded-2xl"
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
