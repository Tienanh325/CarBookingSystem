import { useEffect, useMemo, useState, type FormEvent } from "react";
import { apiRequest, mutate } from "../services/api";
import { useResource } from "../services/live";
import { money, type AvailableDriver, type Point, type RentalBooking, type RentalQuote } from "../types";
import { AddressAutocomplete } from "./AddressAutocomplete";
import { Feedback } from "./LiveUI";

type PackageId = "HOURLY" | "DAILY" | "INTERCITY";

const PACKAGES: {
  id: PackageId;
  title: string;
  desc: string;
  priceText: string;
  unit: string;
  icon: string;
  defaultHours: number;
  badge?: string;
}[] = [
  {
    id: "HOURLY",
    title: "Theo giờ / Đô thị",
    desc: "Tối thiểu 3 tiếng. Thích hợp đi tiệc, tiếp khách, di chuyển nội đô.",
    priceText: "150.000đ",
    unit: "/giờ",
    icon: "schedule",
    defaultHours: 4,
    badge: "Phổ biến"
  },
  {
    id: "DAILY",
    title: "Trọn gói theo ngày",
    desc: "Khung 8 - 10 tiếng làm việc. Dành cho công tác & họp đối tác.",
    priceText: "1.200.000đ",
    unit: "/ngày",
    icon: "today",
    defaultHours: 10
  },
  {
    id: "INTERCITY",
    title: "Đường dài / Đi tỉnh",
    desc: "Tài xế giàu kinh nghiệm cao tốc, đèo dốc & lưu trú an toàn.",
    priceText: "1.500.000đ",
    unit: "/ngày+",
    icon: "distance",
    defaultHours: 24
  }
];

const QUICK_HUBS: { label: string; point: Point }[] = [
  {
    label: "Landmark 81",
    point: { address: "Landmark 81, P.22, Bình Thạnh, TP.HCM", lat: 10.7952, lng: 106.7218 }
  },
  {
    label: "Sân bay Tân Sơn Nhất",
    point: { address: "Sân bay Quốc tế Tân Sơn Nhất, Q. Tân Bình", lat: 10.8188, lng: 106.6519 }
  },
  {
    label: "Bitexco Quận 1",
    point: { address: "Bitexco Financial Tower, Quận 1", lat: 10.7717, lng: 106.7044 }
  }
];

const FALLBACK_DRIVER_IMG =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDSEju6DDvC7MRJAAZm9dsPsybPYPjCZsQHbg_MGVaQsqmLga457MVDcULxYqIy_yXJqutltWlzb5H7w1vUXQKjsfcg942v3_WQ2XqN867MYc7YHsN-ywsThwz9tb1WUvoRwHkD4PWRjB4Ut90z8CKnflcahcWgTsGqf3whYHTxuXsz3hz8SgsdrckdN3iVbJnR65n2IiM56LqMt74fHIIl5EWgiwg5ttTuMj0ph18";

function defaultDateValue(offsetHours: number) {
  const target = new Date(Date.now() + offsetHours * 3_600_000 + 7 * 3_600_000);
  return target.toISOString().slice(0, 10);
}

function addHoursToLocal(dateStr: string, timeStr: string, hours: number) {
  const start = new Date(`${dateStr}T${timeStr}:00+07:00`);
  return new Date(start.getTime() + hours * 3_600_000);
}

function formatHourEnd(dateStr: string, timeStr: string, hours: number) {
  const end = new Date(addHoursToLocal(dateStr, timeStr, hours).getTime() + 7 * 3_600_000);
  const hh = String(end.getUTCHours()).padStart(2, "0");
  const mm = String(end.getUTCMinutes()).padStart(2, "0");
  return `${timeStr} - ${hh}:${mm} (${hours} giờ)`;
}

export function PrivateDriverView({
  initialPickup,
  onGoHome,
  onBooked
}: {
  initialPickup?: Point | null;
  onGoHome?: () => void;
  onBooked: (rental: RentalBooking) => void;
}) {
  const [pkg, setPkg] = useState<PackageId>("HOURLY");
  const [pickupPoint, setPickupPoint] = useState<Point | null>(initialPickup ?? QUICK_HUBS[0].point);
  const [returnPoint, setReturnPoint] = useState<Point | null>({
    address: "Khách sạn Caravelle Saigon, 19 Công Trường Lam Sơn, Q.1",
    lat: 10.7765,
    lng: 106.7037
  });
  const [showMultistop, setShowMultistop] = useState(true);
  const [pickupDate, setPickupDate] = useState(() => defaultDateValue(3));
  const [startTime, setStartTime] = useState("18:30");
  const [durationHours, setDurationHours] = useState(4);
  const [transmission, setTransmission] = useState<"AUTO" | "MANUAL">("AUTO");
  const [modelName, setModelName] = useState("Mercedes-Benz E300 AMG (2023)");
  const [segment, setSegment] = useState("Sedan Hạng Sang (Mercedes E/S, BMW 5/7, Lexus ES/LS)");
  const [licensePlate, setLicensePlate] = useState("51K - 889.99");
  const [color, setColor] = useState("Đen Obsidian");

  const [vipAttire, setVipAttire] = useState(true);
  const [nonSmoking, setNonSmoking] = useState(true);
  const [englishSpeaking, setEnglishSpeaking] = useState(false);
  const [ndaRequired, setNdaRequired] = useState(true);
  const [notes, setNotes] = useState("");

  const [preferredDriverId, setPreferredDriverId] = useState<string>("");
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"WALLET" | "VIETQR" | "CASH">("VIETQR");

  const [quote, setQuote] = useState<RentalQuote | null>(null);
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const pickupIso = useMemo(
    () => new Date(`${pickupDate}T${startTime}:00+07:00`).toISOString(),
    [pickupDate, startTime]
  );
  const returnIso = useMemo(
    () => addHoursToLocal(pickupDate, startTime, durationHours).toISOString(),
    [pickupDate, startTime, durationHours]
  );

  const driverQuery = new URLSearchParams({
    pickupAt: pickupIso,
    returnAt: returnIso,
    transmission,
    ...(englishSpeaking ? { englishSpeaking: "true" } : {})
  });
  const availableDrivers = useResource<AvailableDriver[]>(`/drivers/available?${driverQuery}`);
  const drivers = useMemo(() => availableDrivers.data ?? [], [availableDrivers.data]);
  const selectedDriver = drivers.find((d) => d.id === preferredDriverId) ?? drivers[0] ?? null;

  useEffect(() => {
    if (!preferredDriverId && drivers.length > 0) {
      setPreferredDriverId(drivers[0].id);
    }
  }, [drivers, preferredDriverId]);

  useEffect(() => {
    if (!pickupPoint) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    setQuoteBusy(true);
    setQuoteError("");
    void apiRequest<RentalQuote>("/rentals/estimate", {
      method: "POST",
      body: JSON.stringify({
        rentalMode: "DRIVER_ONLY",
        pickupMethod: "DELIVERY",
        pickupAt: pickupIso,
        returnAt: returnIso,
        deliveryPoint: pickupPoint,
        privateDriverPackage: pkg,
        ...(selectedDriver ? { preferredDriverId: selectedDriver.id } : {}),
        ...(appliedPromo ? { promotionCode: appliedPromo } : {})
      })
    })
      .then((res) => {
        if (!cancelled) setQuote(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setQuote(null);
          setQuoteError((err as Error).message);
        }
      })
      .finally(() => {
        if (!cancelled) setQuoteBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pickupIso, returnIso, pickupPoint, pkg, selectedDriver, appliedPromo]);

  function selectPackage(next: PackageId) {
    setPkg(next);
    const found = PACKAGES.find((p) => p.id === next);
    if (found) setDurationHours(found.defaultHours);
  }

  function detectCurrentLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickupPoint({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          address: `Vị trí hiện tại (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        });
      },
      () => {
        setPickupPoint(QUICK_HUBS[0].point);
      }
    );
  }

  async function submitBooking(e: FormEvent) {
    e.preventDefault();
    if (!pickupPoint) {
      setSubmitError("Vui lòng chọn điểm đón / vị trí đậu xe của bạn.");
      return;
    }
    if (!modelName.trim() || !licensePlate.trim()) {
      setSubmitError("Vui lòng nhập đầy đủ dòng xe và biển số xe cá nhân.");
      return;
    }
    setSubmitBusy(true);
    setSubmitError("");
    try {
      const created = await mutate<RentalBooking>("/rentals", {
        rentalMode: "DRIVER_ONLY",
        pickupMethod: "DELIVERY",
        pickupAt: pickupIso,
        returnAt: returnIso,
        deliveryPoint: pickupPoint,
        ...(showMultistop && returnPoint ? { returnPoint } : {}),
        privateDriverPackage: pkg,
        ...(selectedDriver ? { preferredDriverId: selectedDriver.id } : {}),
        customerVehicleInfo: {
          transmission,
          modelName: modelName.trim(),
          segment: segment.trim() || undefined,
          licensePlate: licensePlate.trim().toUpperCase(),
          color: color.trim() || undefined
        },
        driverPreferences: {
          vipAttire,
          nonSmoking,
          englishSpeaking,
          ndaRequired,
          notes: notes.trim() || undefined
        },
        ...(appliedPromo ? { promotionCode: appliedPromo } : {}),
        paymentMethod
      });
      onBooked(created);
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitBusy(false);
    }
  }

  const activePkgInfo = PACKAGES.find((p) => p.id === pkg) ?? PACKAGES[0];
  const fallbackBase =
    pkg === "HOURLY" ? durationHours * 150_000 : pkg === "DAILY" ? 1_200_000 : 1_500_000;

  return (
    <div className="flex flex-col w-full bg-surface">
      {/* Top Navigation Context / Ambient Luxury Header */}
      <section className="relative w-full bg-surface-container-lowest py-space-lg overflow-hidden">
        <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-secondary-fixed/20 blur-3xl pointer-events-none" />
        <div className="absolute left-1/4 -bottom-32 w-80 h-80 rounded-full bg-surface-variant/40 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-6 lg:px-margin relative z-10">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-space-xs text-on-surface-variant mb-space-sm">
            <button
              type="button"
              onClick={onGoHome}
              className="font-body-sm text-body-sm hover:text-on-surface transition-colors cursor-pointer"
            >
              Trang chủ
            </button>
            <span className="material-symbols-outlined text-[16px] text-outline-variant">chevron_right</span>
            <span className="font-body-sm text-body-sm">Dịch vụ cao cấp</span>
            <span className="material-symbols-outlined text-[16px] text-outline-variant">chevron_right</span>
            <span className="font-body-sm text-body-sm text-secondary font-semibold">Thuê tài xế riêng</span>
          </nav>

          {/* Main Headline Block */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-space-md">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-space-xs px-space-sm py-1 rounded-full bg-secondary-fixed/30 mb-space-xs">
                <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                  GoRent Chauffeur Drive
                </span>
              </div>
              <h1 className="font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface tracking-tight font-extrabold mb-space-xs">
                Đặt Tài Xế Riêng Cầm Lái Xe Của Bạn
              </h1>
              <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                Giải pháp di chuyển an tâm khi dự tiệc ngoại giao, tiếp khách đối tác, công tác liên tỉnh hoặc
                khi quý khách cần hoàn toàn thảnh thơi trên chính chiếc xe thân quen của mình.
              </p>
            </div>

            {/* Emergency Chauffeur Dispatch Hotline Badge */}
            <div className="flex items-center gap-space-sm bg-surface-container-low p-space-sm rounded-xl self-start lg:self-auto">
              <div className="w-10 h-10 rounded-lg bg-primary-container text-secondary-fixed flex items-center justify-center shadow-sm">
                <span className="material-symbols-outlined text-[22px]">bolt</span>
              </div>
              <div className="flex flex-col">
                <span className="font-label-sm text-label-sm uppercase text-on-surface-variant font-bold">
                  Cần tài xế gấp trong 30 phút?
                </span>
                <a
                  className="font-title-md text-title-md font-bold text-on-surface hover:text-secondary transition-colors"
                  href="tel:19008899"
                >
                  1900 8899 • Nhánh 1
                </a>
              </div>
            </div>
          </div>

          {/* Trust Badges Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md mt-space-lg pt-space-md bg-surface-container-lowest">
            <div className="flex items-center gap-space-sm p-space-sm rounded-xl bg-surface-container-low/70">
              <div className="w-9 h-9 rounded-lg bg-surface-container-highest flex items-center justify-center text-primary-container shrink-0">
                <span className="material-symbols-outlined text-[20px]">military_tech</span>
              </div>
              <div className="flex flex-col">
                <span className="font-title-md text-title-md text-on-surface leading-tight">
                  Tài xế &gt;5 năm kinh nghiệm
                </span>
                <span className="font-body-sm text-body-sm text-on-surface-variant">
                  Thành thạo siêu xe &amp; dòng xe Đức/Nhật
                </span>
              </div>
            </div>

            <div className="flex items-center gap-space-sm p-space-sm rounded-xl bg-surface-container-low/70">
              <div className="w-9 h-9 rounded-lg bg-surface-container-highest flex items-center justify-center text-secondary shrink-0">
                <span className="material-symbols-outlined text-[20px]">verified_user</span>
              </div>
              <div className="flex flex-col">
                <span className="font-title-md text-title-md text-on-surface leading-tight">
                  Xác minh tư pháp &amp; Ký NDA
                </span>
                <span className="font-body-sm text-body-sm text-on-surface-variant">
                  Bảo mật thông tin cuộc gọi &amp; hành trình
                </span>
              </div>
            </div>

            <div className="flex items-center gap-space-sm p-space-sm rounded-xl bg-surface-container-low/70">
              <div className="w-9 h-9 rounded-lg bg-surface-container-highest flex items-center justify-center text-primary-container shrink-0">
                <span className="material-symbols-outlined text-[20px]">shield</span>
              </div>
              <div className="flex flex-col">
                <span className="font-title-md text-title-md text-on-surface leading-tight">
                  Bảo hiểm trách nhiệm 2 chiều
                </span>
                <span className="font-body-sm text-body-sm text-on-surface-variant">
                  Định mức bồi thường tới 2.000.000.000đ
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Form & Summary Workspace */}
      <section className="w-full py-space-xl bg-surface">
        <div className="max-w-7xl mx-auto px-6 lg:px-margin">
          <form onSubmit={submitBooking} className="grid grid-cols-1 lg:grid-cols-12 gap-gutter items-start">
            {/* LEFT COLUMN: Comprehensive Reservation Setup (7 Columns) */}
            <div className="lg:col-span-7 flex flex-col gap-space-lg">
              <div className="bg-surface-container-lowest rounded-2xl shadow-sm p-space-lg flex flex-col gap-space-xl">
                {/* STEP 1: Service Package Selection */}
                <div className="flex flex-col gap-space-md">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-space-sm">
                      <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary text-label-sm font-label-sm flex items-center justify-center">
                        1
                      </span>
                      <h2 className="font-title-lg text-title-lg text-on-surface font-bold tracking-tight">
                        Chọn gói dịch vụ tài xế
                      </h2>
                    </div>
                    <span className="font-label-sm text-label-sm text-secondary uppercase font-bold tracking-wider">
                      Linh hoạt theo giờ
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-space-sm">
                    {PACKAGES.map((item) => {
                      const active = pkg === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectPackage(item.id)}
                          className={`relative text-left p-space-md rounded-xl transition-all duration-200 group focus:outline-none cursor-pointer ${
                            active
                              ? "bg-surface-container-low ring-1 ring-secondary/40"
                              : "bg-surface-container-lowest hover:bg-surface-container-low"
                          }`}
                        >
                          {item.badge && (
                            <div className="absolute -top-2.5 right-3 bg-secondary text-on-secondary px-2 py-0.5 rounded-full font-label-sm text-label-sm uppercase tracking-wider shadow-sm">
                              {item.badge}
                            </div>
                          )}
                          <div className="flex items-center justify-between mb-space-sm">
                            <span
                              className={`material-symbols-outlined text-[26px] ${
                                active
                                  ? "text-secondary"
                                  : "text-on-surface-variant group-hover:text-on-surface"
                              }`}
                            >
                              {item.icon}
                            </span>
                            <span
                              className={`material-symbols-outlined text-[20px] font-bold transition-opacity ${
                                active ? "text-on-surface opacity-100" : "text-outline-variant opacity-0"
                              }`}
                            >
                              check_circle
                            </span>
                          </div>
                          <div className="font-title-md text-title-md text-on-surface font-bold mb-space-xs">
                            {item.title}
                          </div>
                          <div className="font-body-sm text-body-sm text-on-surface-variant">{item.desc}</div>
                          <div className="mt-space-md pt-space-xs font-title-md text-title-md text-on-surface font-bold">
                            {item.priceText}
                            <span className="font-body-sm text-body-sm text-on-surface-variant font-normal">
                              {item.unit}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* STEP 2: Route, Date & Operating Hours */}
                <div className="flex flex-col gap-space-md">
                  <div className="flex items-center gap-space-sm">
                    <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary text-label-sm font-label-sm flex items-center justify-center">
                      2
                    </span>
                    <h2 className="font-title-lg text-title-lg text-on-surface font-bold tracking-tight">
                      Lộ trình &amp; Thời gian phục vụ
                    </h2>
                  </div>

                  <div className="flex flex-col gap-space-sm">
                    {/* Pickup Point */}
                    <div className="flex flex-col gap-1.5">
                      <div className="font-label-md text-label-md text-on-surface font-medium flex items-center justify-between">
                        <span>
                          Điểm đón khách (Địa chỉ xe đậu) <span className="text-error">*</span>
                        </span>
                        <button
                          type="button"
                          onClick={detectCurrentLocation}
                          className="text-secondary font-label-sm text-label-sm hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">my_location</span> Vị trí
                          hiện tại
                        </button>
                      </div>
                      <AddressAutocomplete
                        label=""
                        value={pickupPoint}
                        onChange={setPickupPoint}
                      />

                      {/* Quick Address Chips */}
                      <div className="flex flex-wrap items-center gap-space-xs mt-1">
                        <span className="font-label-sm text-label-sm text-on-surface-variant">
                          Gợi ý nhanh:
                        </span>
                        {QUICK_HUBS.map((hub) => (
                          <button
                            key={hub.label}
                            type="button"
                            onClick={() => setPickupPoint(hub.point)}
                            className="font-body-sm text-body-sm bg-surface-container px-2.5 py-1 rounded-lg hover:bg-surface-container-high transition-colors cursor-pointer"
                          >
                            {hub.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Drop-off Point / Multi-stop */}
                    <div className="flex flex-col gap-1.5 mt-space-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-label-md text-label-md text-on-surface font-medium">
                          Điểm đến dự kiến (Tuỳ chọn cho gói theo giờ)
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowMultistop((v) => !v)}
                          className="font-label-sm text-label-sm text-secondary hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">alt_route</span>{" "}
                          {showMultistop ? "Ẩn điểm dừng" : "Thêm điểm dừng"}
                        </button>
                      </div>
                      {showMultistop && (
                        <AddressAutocomplete
                          label=""
                          value={returnPoint}
                          onChange={setReturnPoint}
                          required={false}
                        />
                      )}
                    </div>

                    {/* Date & Hours 3-Column Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-space-sm mt-space-xs">
                      <div className="flex flex-col gap-1.5">
                        <label className="font-label-md text-label-md text-on-surface font-medium">
                          Ngày đón <span className="text-error">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <span className="material-symbols-outlined absolute left-3.5 text-on-surface-variant text-[18px] pointer-events-none">
                            calendar_today
                          </span>
                          <input
                            type="date"
                            required
                            value={pickupDate}
                            onChange={(e) => setPickupDate(e.target.value)}
                            className="w-full bg-surface-container-low pl-10 pr-space-sm py-3 rounded-xl font-body-md text-body-md text-on-surface focus:bg-surface-container-lowest focus:outline-none focus:shadow-md transition-all"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="font-label-md text-label-md text-on-surface font-medium">
                          Giờ bắt đầu <span className="text-error">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <span className="material-symbols-outlined absolute left-3.5 text-on-surface-variant text-[18px] pointer-events-none">
                            schedule
                          </span>
                          <select
                            value={startTime}
                            onChange={(e) => setStartTime(e.target.value)}
                            className="w-full bg-surface-container-low pl-10 pr-space-md py-3 rounded-xl font-body-md text-body-md text-on-surface focus:bg-surface-container-lowest focus:outline-none focus:shadow-md transition-all appearance-none"
                          >
                            <option value="08:00">08:00 sáng</option>
                            <option value="12:00">12:00 trưa</option>
                            <option value="17:00">17:00 chiều</option>
                            <option value="17:30">17:30 chiều</option>
                            <option value="18:00">18:00 tối</option>
                            <option value="18:30">18:30 tối</option>
                            <option value="19:00">19:00 tối</option>
                            <option value="19:30">19:30 tối</option>
                            <option value="20:00">20:00 tối</option>
                            <option value="21:00">21:00 đêm</option>
                          </select>
                          <span className="material-symbols-outlined absolute right-3 text-on-surface-variant text-[18px] pointer-events-none">
                            expand_more
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="font-label-md text-label-md text-on-surface font-medium">
                          Thời lượng dự kiến <span className="text-error">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <span className="material-symbols-outlined absolute left-3.5 text-on-surface-variant text-[18px] pointer-events-none">
                            hourglass_bottom
                          </span>
                          <select
                            value={durationHours}
                            onChange={(e) => setDurationHours(Number(e.target.value))}
                            className="w-full bg-surface-container-low pl-10 pr-space-md py-3 rounded-xl font-body-md text-body-md text-on-surface focus:bg-surface-container-lowest focus:outline-none focus:shadow-md transition-all appearance-none"
                          >
                            <option value={3}>3 giờ (Gói tối thiểu)</option>
                            <option value={4}>4 giờ (Tiêu chuẩn)</option>
                            <option value={6}>6 giờ</option>
                            <option value={8}>8 giờ (Trọn buổi)</option>
                            <option value={10}>10 giờ (Cả ngày)</option>
                            <option value={24}>24 giờ (Liên tỉnh)</option>
                          </select>
                          <span className="material-symbols-outlined absolute right-3 text-on-surface-variant text-[18px] pointer-events-none">
                            expand_more
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* STEP 3: Vehicle Specs (Client's Car Verification) */}
                <div className="flex flex-col gap-space-md">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-space-sm">
                      <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary text-label-sm font-label-sm flex items-center justify-center">
                        3
                      </span>
                      <h2 className="font-title-lg text-title-lg text-on-surface font-bold tracking-tight">
                        Thông tin xe của Quý Khách
                      </h2>
                    </div>
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      Tài xế chuẩn bị hồ sơ vận hành
                    </span>
                  </div>

                  {/* Transmission Toggle (AT vs MT) */}
                  <div className="flex flex-col gap-1.5">
                    <label className="font-label-md text-label-md text-on-surface font-medium">
                      Loại hộp số xe <span className="text-error">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-space-sm">
                      <button
                        type="button"
                        onClick={() => setTransmission("AUTO")}
                        className={`flex items-center justify-center gap-space-xs py-3 px-space-md rounded-xl font-title-md text-title-md transition-all cursor-pointer ${
                          transmission === "AUTO"
                            ? "bg-primary-container text-on-primary"
                            : "bg-surface-container text-on-surface hover:bg-surface-container-high"
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-[20px] ${
                            transmission === "AUTO" ? "text-secondary-fixed" : "text-on-surface-variant"
                          }`}
                        >
                          tune
                        </span>
                        <span>Số Tự Động (AT / Tự Động Vô Cấp)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTransmission("MANUAL")}
                        className={`flex items-center justify-center gap-space-xs py-3 px-space-md rounded-xl font-title-md text-title-md transition-all cursor-pointer ${
                          transmission === "MANUAL"
                            ? "bg-primary-container text-on-primary"
                            : "bg-surface-container text-on-surface hover:bg-surface-container-high"
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-[20px] ${
                            transmission === "MANUAL" ? "text-secondary-fixed" : "text-on-surface-variant"
                          }`}
                        >
                          swap_driving_apps
                        </span>
                        <span>Số Sàn (MT)</span>
                      </button>
                    </div>
                  </div>

                  {/* Car Brand/Model and Segment */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-space-sm">
                    <div className="flex flex-col gap-1.5">
                      <label className="font-label-md text-label-md text-on-surface font-medium">
                        Hãng &amp; Dòng xe <span className="text-error">*</span>
                      </label>
                      <div className="relative flex items-center">
                        <span className="material-symbols-outlined absolute left-3.5 text-on-surface-variant text-[18px] pointer-events-none">
                          directions_car
                        </span>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={modelName}
                          onChange={(e) => setModelName(e.target.value)}
                          placeholder="VD: Porsche Cayenne, Lexus RX350, VF8..."
                          className="w-full bg-surface-container-low pl-10 pr-space-md py-3 rounded-xl font-body-md text-body-md text-on-surface focus:bg-surface-container-lowest focus:outline-none focus:shadow-md transition-all"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="font-label-md text-label-md text-on-surface font-medium">
                        Phân khúc xe <span className="text-error">*</span>
                      </label>
                      <div className="relative flex items-center">
                        <span className="material-symbols-outlined absolute left-3.5 text-on-surface-variant text-[18px] pointer-events-none">
                          category
                        </span>
                        <select
                          value={segment}
                          onChange={(e) => setSegment(e.target.value)}
                          className="w-full bg-surface-container-low pl-10 pr-space-md py-3 rounded-xl font-body-md text-body-md text-on-surface focus:bg-surface-container-lowest focus:outline-none focus:shadow-md transition-all appearance-none"
                        >
                          <option value="Sedan Hạng Sang (Mercedes E/S, BMW 5/7, Lexus ES/LS)">
                            Sedan Hạng Sang (Mercedes E/S, BMW 5/7, Lexus ES/LS)
                          </option>
                          <option value="SUV 5-7 chỗ (Porsche, Lexus RX, Ford Explorer, VF9)">
                            SUV 5-7 chỗ (Porsche, Lexus RX, Ford Explorer, VF9)
                          </option>
                          <option value="Sedan phổ thông (Camry, Mazda 6, Civic, K5)">
                            Sedan phổ thông (Camry, Mazda 6, Civic, K5)
                          </option>
                          <option value="MPV Hạng Thương Gia (Kia Carnival, Toyota Alphard)">
                            MPV Hạng Thương Gia (Kia Carnival, Toyota Alphard)
                          </option>
                          <option value="Siêu xe thể thao (Porsche 911, Ferrari, Maserati...)">
                            Siêu xe thể thao (Porsche 911, Ferrari, Maserati...)
                          </option>
                        </select>
                        <span className="material-symbols-outlined absolute right-3 text-on-surface-variant text-[18px] pointer-events-none">
                          expand_more
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Plate & Color */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-space-sm">
                    <div className="flex flex-col gap-1.5">
                      <label className="font-label-md text-label-md text-on-surface font-medium">
                        Biển số xe (để tài xế nhận diện)
                      </label>
                      <div className="relative flex items-center">
                        <span className="material-symbols-outlined absolute left-3.5 text-on-surface-variant text-[18px] pointer-events-none">
                          badge
                        </span>
                        <input
                          type="text"
                          required
                          minLength={4}
                          value={licensePlate}
                          onChange={(e) => setLicensePlate(e.target.value)}
                          placeholder="51K - 123.45"
                          className="w-full uppercase tracking-wider bg-surface-container-low pl-10 pr-space-md py-3 rounded-xl font-body-md text-body-md text-on-surface focus:bg-surface-container-lowest focus:outline-none focus:shadow-md transition-all"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="font-label-md text-label-md text-on-surface font-medium">
                        Màu sắc xe
                      </label>
                      <div className="relative flex items-center">
                        <span className="material-symbols-outlined absolute left-3.5 text-on-surface-variant text-[18px] pointer-events-none">
                          palette
                        </span>
                        <input
                          type="text"
                          value={color}
                          onChange={(e) => setColor(e.target.value)}
                          placeholder="Đen / Trắng / Xanh cavansite..."
                          className="w-full bg-surface-container-low pl-10 pr-space-md py-3 rounded-xl font-body-md text-body-md text-on-surface focus:bg-surface-container-lowest focus:outline-none focus:shadow-md transition-all"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* STEP 4: Chauffeur Requirements & Protocol Preferences */}
                <div className="flex flex-col gap-space-md">
                  <div className="flex items-center gap-space-sm">
                    <span className="w-6 h-6 rounded-full bg-primary-container text-on-primary text-label-sm font-label-sm flex items-center justify-center">
                      4
                    </span>
                    <h2 className="font-title-lg text-title-lg text-on-surface font-bold tracking-tight">
                      Yêu cầu đặc biệt cho Tài xế
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-space-sm">
                    <label className="flex items-start gap-space-sm p-space-sm rounded-xl bg-surface-container-low cursor-pointer hover:bg-surface-container transition-colors">
                      <input
                        type="checkbox"
                        checked={vipAttire}
                        onChange={(e) => setVipAttire(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded text-primary-container accent-primary-container focus:ring-0"
                      />
                      <div className="flex flex-col">
                        <span className="font-title-md text-title-md text-on-surface font-medium">
                          Trang phục Vest đen VIP
                        </span>
                        <span className="font-body-sm text-body-sm text-on-surface-variant">
                          Cà vạt, sơ mi trắng chuẩn nghi lễ ngoại giao.
                        </span>
                      </div>
                    </label>

                    <label className="flex items-start gap-space-sm p-space-sm rounded-xl bg-surface-container-low cursor-pointer hover:bg-surface-container transition-colors">
                      <input
                        type="checkbox"
                        checked={nonSmoking}
                        onChange={(e) => setNonSmoking(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded text-primary-container accent-primary-container focus:ring-0"
                      />
                      <div className="flex flex-col">
                        <span className="font-title-md text-title-md text-on-surface font-medium">
                          Tài xế tuyệt đối không hút thuốc
                        </span>
                        <span className="font-body-sm text-body-sm text-on-surface-variant">
                          Không mùi khói, giữ gìn không gian xe trong lành.
                        </span>
                      </div>
                    </label>

                    <label className="flex items-start gap-space-sm p-space-sm rounded-xl bg-surface-container-low cursor-pointer hover:bg-surface-container transition-colors">
                      <input
                        type="checkbox"
                        checked={englishSpeaking}
                        onChange={(e) => setEnglishSpeaking(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded text-primary-container accent-primary-container focus:ring-0"
                      />
                      <div className="flex flex-col">
                        <span className="font-title-md text-title-md text-on-surface font-medium">
                          Giao tiếp tiếng Anh lưu loát
                        </span>
                        <span className="font-body-sm text-body-sm text-on-surface-variant">
                          Tiếp đón khách quốc tế, chuyên gia đối tác.
                        </span>
                      </div>
                    </label>

                    <label className="flex items-start gap-space-sm p-space-sm rounded-xl bg-surface-container-low cursor-pointer hover:bg-surface-container transition-colors">
                      <input
                        type="checkbox"
                        checked={ndaRequired}
                        onChange={(e) => setNdaRequired(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded text-primary-container accent-primary-container focus:ring-0"
                      />
                      <div className="flex flex-col">
                        <span className="font-title-md text-title-md text-on-surface font-medium">
                          Thỏa thuận bảo mật riêng (NDA)
                        </span>
                        <span className="font-body-sm text-body-sm text-on-surface-variant">
                          Ký số cam kết bảo mật nội dung kinh doanh.
                        </span>
                      </div>
                    </label>
                  </div>

                  {/* Backend driver & payment selector */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-space-sm">
                    <div className="flex flex-col gap-1.5">
                      <label className="font-label-md text-label-md text-on-surface font-medium">
                        Chỉ định tài xế khả dụng ({drivers.length})
                      </label>
                      <select
                        value={preferredDriverId}
                        onChange={(e) => setPreferredDriverId(e.target.value)}
                        className="w-full bg-surface-container-low px-space-md py-3 rounded-xl font-body-md text-body-md text-on-surface"
                      >
                        {!drivers.length && (
                          <option value="">Hệ thống tự động điều phối tài xế gần nhất</option>
                        )}
                        {drivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.user.fullName} · ★ {Number(d.ratingAvg).toFixed(1)} ({d.experienceYears} năm KN)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="font-label-md text-label-md text-on-surface font-medium">
                        Phương thức thanh toán
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as "WALLET" | "VIETQR" | "CASH")}
                        className="w-full bg-surface-container-low px-space-md py-3 rounded-xl font-body-md text-body-md text-on-surface"
                      >
                        <option value="VIETQR">Chuyển khoản VietQR 24/7</option>
                        <option value="WALLET">Ví điện tử GoRent</option>
                        <option value="CASH">Thanh toán tiền mặt khi đón</option>
                      </select>
                    </div>
                  </div>

                  {/* Additional Notes */}
                  <div className="flex flex-col gap-1.5 mt-space-xs">
                    <label className="font-label-md text-label-md text-on-surface font-medium">
                      Ghi chú cho tài xế (Vị trí đỗ xe, mã hầm, hotline lễ tân...)
                    </label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="VD: Xe đậu tại hầm B2 tháp Landmark 81, vị trí ô đỗ P14. Khi đến vui lòng gọi trước 10 phút, không bấm còi..."
                      className="w-full bg-surface-container-low p-space-sm rounded-xl font-body-md text-body-md text-on-surface focus:bg-surface-container-lowest focus:outline-none focus:shadow-md transition-all resize-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Sticky Price Breakdown & Chauffeur Profile (5 Columns) */}
            <div className="lg:col-span-5 flex flex-col gap-space-md lg:sticky lg:top-28">
              {/* Sticky Pricing Card */}
              <div className="bg-surface-container-lowest rounded-2xl shadow-xl p-space-lg flex flex-col gap-space-md relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-secondary-fixed-dim via-secondary to-primary-container" />

                <div className="flex items-center justify-between pb-space-sm">
                  <div className="flex items-center gap-space-xs">
                    <div className="w-8 h-8 rounded-lg bg-secondary-fixed/40 flex items-center justify-center">
                      <span className="material-symbols-outlined text-secondary text-[20px]">
                        receipt_long
                      </span>
                    </div>
                    <h3 className="font-title-lg text-title-lg font-bold text-on-surface">
                      Tóm tắt đặt dịch vụ
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-surface-container-low font-label-sm text-label-sm text-secondary uppercase font-bold tracking-wider">
                    GoRent Prestige
                  </span>
                </div>

                {/* Summary Trip Parameters Box */}
                <div className="bg-surface-container-low rounded-xl p-space-sm flex flex-col gap-space-xs">
                  <div className="flex items-center justify-between font-body-sm text-body-sm">
                    <span className="text-on-surface-variant flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px]">local_taxi</span> Gói dịch vụ:
                    </span>
                    <span className="font-title-md text-title-md text-on-surface font-semibold">
                      {activePkgInfo.title}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-body-sm text-body-sm">
                    <span className="text-on-surface-variant flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px]">schedule</span> Thời gian:
                    </span>
                    <span className="font-body-md text-body-md text-on-surface font-medium">
                      {formatHourEnd(pickupDate, startTime, durationHours)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-body-sm text-body-sm">
                    <span className="text-on-surface-variant flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px]">directions_car</span> Phương
                      tiện:
                    </span>
                    <span className="font-body-md text-body-md text-on-surface font-medium truncate max-w-[210px]">
                      {modelName} ({transmission === "MANUAL" ? "MT" : "AT"})
                    </span>
                  </div>
                </div>

                {/* Price Breakdown */}
                <div className="flex flex-col gap-space-xs py-space-xs">
                  {quoteBusy && (
                    <span className="text-xs text-on-surface-variant">Đang tính báo giá chuẩn từ hệ thống...</span>
                  )}
                  {quoteError && <Feedback error={quoteError} />}
                  <div className="flex items-center justify-between font-body-md text-body-md text-on-surface-variant">
                    <span>
                      Đơn giá cơ bản ({durationHours} giờ x{" "}
                      {pkg === "HOURLY" ? "150.000đ" : activePkgInfo.priceText})
                    </span>
                    <span className="text-on-surface font-medium">
                      {quote ? money(quote.driverFee) : money(fallbackBase)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-body-md text-body-md text-on-surface-variant">
                    <span className="flex items-center gap-1">
                      Phụ phí ngoài giờ (sau 22:00)
                      <span
                        className="material-symbols-outlined text-[14px] text-outline"
                        title="Miễn phí 30 phút đầu tiên sau 22h"
                      >
                        info
                      </span>
                    </span>
                    <span className="text-secondary font-medium">0đ (Tặng 30p)</span>
                  </div>
                  <div className="flex items-center justify-between font-body-md text-body-md text-on-surface-variant">
                    <span className="flex items-center gap-1">
                      Bảo hiểm trách nhiệm GoRent Care
                      <span className="material-symbols-outlined text-[14px] text-secondary">verified</span>
                    </span>
                    <span className="text-secondary font-medium">Bao gồm (0đ)</span>
                  </div>
                  {quote && Number(quote.platformServiceFee) > 0 && (
                    <div className="flex items-center justify-between font-body-md text-body-md text-on-surface-variant">
                      <span>Phí vận hành &amp; nền tảng</span>
                      <span className="text-on-surface font-medium">{money(quote.platformServiceFee)}</span>
                    </div>
                  )}
                  {quote && Number(quote.discountAmount) > 0 && (
                    <div className="flex items-center justify-between font-body-md text-body-md text-on-surface-variant">
                      <span>Mã ưu đãi {appliedPromo}</span>
                      <span className="text-error font-medium">−{money(quote.discountAmount)}</span>
                    </div>
                  )}
                </div>

                {/* Voucher / Promo Code Box */}
                <div className="flex items-center gap-space-xs bg-surface-container-low p-1.5 rounded-xl">
                  <div className="relative flex-1 flex items-center">
                    <span className="material-symbols-outlined absolute left-2.5 text-[18px] text-on-surface-variant">
                      sell
                    </span>
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="Nhập mã ưu đãi (VD: GORENTFIRST)"
                      className="w-full bg-transparent pl-8 pr-2 py-1.5 font-label-md text-label-md text-on-surface uppercase placeholder:normal-case placeholder:text-on-surface-variant focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setAppliedPromo(promoCode.trim().toUpperCase())}
                    className="px-space-md py-1.5 rounded-lg bg-surface-container-highest hover:bg-secondary hover:text-on-secondary text-on-surface font-label-sm text-label-sm uppercase font-bold transition-all cursor-pointer"
                  >
                    Áp dụng
                  </button>
                </div>

                {/* Total Price Calculation */}
                <div className="pt-space-sm flex items-end justify-between bg-surface-container-lowest">
                  <div className="flex flex-col">
                    <span className="font-body-sm text-body-sm text-on-surface-variant">
                      Tổng chi phí dự tính
                    </span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      Đã gồm VAT &amp; bảo hiểm lái xe
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-headline-md text-headline-md font-extrabold text-on-surface tracking-tight">
                      {quote ? money(quote.estimatedRentalTotal) : money(fallbackBase)}
                    </span>
                  </div>
                </div>

                {submitError && <Feedback error={submitError} />}

                {/* Main Luxury CTA */}
                <button
                  type="submit"
                  disabled={submitBusy}
                  className="w-full py-3.5 px-space-md rounded-xl bg-primary-container text-on-primary hover:bg-on-surface transition-all duration-300 font-title-md text-title-md font-bold flex items-center justify-center gap-space-xs shadow-lg group cursor-pointer"
                >
                  <span className="text-secondary-fixed font-bold">
                    {submitBusy ? "Đang điều phối tài xế..." : "Xác Nhận Đặt Tài Xế Riêng"}
                  </span>
                  <span className="material-symbols-outlined text-[20px] text-secondary-fixed group-hover:translate-x-1 transition-transform">
                    arrow_forward
                  </span>
                </button>

                {/* Guarantees Bullet points under CTA */}
                <div className="flex flex-wrap items-center justify-between gap-y-1 text-on-surface-variant font-label-sm text-label-sm pt-space-xs">
                  <span className="flex items-center gap-1">
                    <span className="text-secondary">✓</span> Hủy miễn phí trước 2 tiếng
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="text-secondary">✓</span> Có mặt trước 15 phút
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="text-secondary">✓</span> Hỗ trợ 24/7
                  </span>
                </div>
              </div>

              {/* Representative Chauffeur Profile Card */}
              <div className="bg-surface-container-lowest rounded-2xl shadow-sm p-space-md flex flex-col gap-space-sm">
                <div className="flex items-center justify-between">
                  <span className="font-label-sm text-label-sm text-secondary uppercase font-bold tracking-wider">
                    Tài xế tiêu biểu điều phối
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container font-label-sm text-label-sm text-on-surface">
                    <span className="w-1.5 h-1.5 rounded-full bg-secondary" /> Sẵn sàng nhận chuyến
                  </span>
                </div>

                <div className="flex items-center gap-space-md pt-space-xs">
                  <div className="relative w-16 h-16 rounded-xl overflow-hidden shadow-sm shrink-0">
                    <img
                      src={selectedDriver?.user.avatarUrl || FALLBACK_DRIVER_IMG}
                      alt={selectedDriver?.user.fullName ?? "Nguyễn Văn Hùng"}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex flex-col flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <h4 className="font-title-md text-title-md font-bold text-on-surface truncate">
                        {selectedDriver?.user.fullName ?? "Nguyễn Văn Hùng"}
                      </h4>
                      <span
                        className="material-symbols-outlined text-secondary text-[18px]"
                        title="Xác minh chính danh GoRent"
                      >
                        verified
                      </span>
                    </div>
                    <div className="flex items-center gap-space-xs mt-0.5">
                      <div className="flex items-center text-secondary">
                        <span className="material-symbols-outlined ms-fill text-[16px]">star</span>
                        <span className="font-title-md text-title-md font-bold ml-0.5">
                          {selectedDriver ? Number(selectedDriver.ratingAvg).toFixed(2) : "4.98"}
                        </span>
                      </div>
                      <span className="text-on-surface-variant font-body-sm text-body-sm">
                        • {selectedDriver?.totalRentals ?? 280}+ chuyến VIP
                      </span>
                    </div>
                    <span className="font-body-sm text-body-sm text-on-surface-variant truncate mt-0.5">
                      {selectedDriver?.experienceYears ?? 8} năm cầm lái Mercedes, Porsche, Land Rover
                    </span>
                  </div>
                </div>

                {/* Chauffeur Safety Commitments */}
                <div className="bg-surface-container-low rounded-xl p-space-sm flex flex-col gap-space-xs mt-space-xs">
                  <div className="flex items-start gap-space-xs font-body-sm text-body-sm">
                    <span className="material-symbols-outlined text-secondary text-[16px] mt-0.5">
                      check_circle
                    </span>
                    <span className="text-on-surface">
                      100% Lý lịch tư pháp trong sạch, xét nghiệm độc chất định kỳ.
                    </span>
                  </div>
                  <div className="flex items-start gap-space-xs font-body-sm text-body-sm">
                    <span className="material-symbols-outlined text-secondary text-[16px] mt-0.5">
                      check_circle
                    </span>
                    <span className="text-on-surface">
                      Thuần thục tính năng an toàn xe sang, công nghệ hỗ trợ lái ADAS.
                    </span>
                  </div>
                  <div className="flex items-start gap-space-xs font-body-sm text-body-sm">
                    <span className="material-symbols-outlined text-secondary text-[16px] mt-0.5">
                      check_circle
                    </span>
                    <span className="text-on-surface">
                      Tuân thủ nghiêm ngặt tác phong đỗ xe, mở cửa và giữ kín đời tư.
                    </span>
                  </div>
                </div>
              </div>

              {/* Corporate NDA & Direct Assistance Notice */}
              <div className="p-space-sm rounded-xl bg-surface-container-low flex items-center justify-between">
                <div className="flex items-center gap-space-xs">
                  <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                    assignment_turned_in
                  </span>
                  <span className="font-body-sm text-body-sm text-on-surface-variant">
                    Cần hợp đồng doanh nghiệp xuất hoá đơn đỏ?
                  </span>
                </div>
                <a
                  href="tel:19008899"
                  className="font-label-md text-label-md text-on-surface font-bold hover:text-secondary transition-colors underline"
                >
                  Báo giá B2B
                </a>
              </div>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
