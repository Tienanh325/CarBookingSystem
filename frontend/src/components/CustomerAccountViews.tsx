import { useEffect, useState, type FormEvent } from "react";
import { apiRequest, mutate } from "../services/api";
import { useLive } from "../services/live";
import {
  date,
  labels,
  money,
  type CustomerDocument,
  type CustomerWallet,
  type RentalBooking
} from "../types";

const HANDOVER_ANGLES = [
  {
    key: "FRONT",
    label: "1. Góc trước xe",
    fallback:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuDpOXDtHX7VXq5xEPXZ2jZBEuQBeTw1MWBIP-VZuBFZLIFmH-nxlqXUfVxdRPTX1lRsX8EMi3GFX88G2M2SK1FAmam46n3A0F2cq7P5VUpGhp2XmqLghwkXJEOQ2osFZTBmQrGK-Ec8SdhoubupbVftVpgFzQJxU2FHGoUNoDxkS6NWgnuJ86KEuwxW-W_GkqZ-f0BCcsWnkZ03w9CIdrPZapUt7ozFtxC4b6qFc3w"
  },
  {
    key: "REAR",
    label: "2. Góc sau đuôi xe",
    fallback:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuCsTCh04IFZEVl1g7L1R5fxZ0gNQQbLRgXDxqBBrP6NaMp0qRcEteGvkqgkOcmIjKuzfRzoX5uNwVu9kHssxGTBGg1fP8S1Z7V9gm3T8r5QXBapkQYoqL_73l4ne91sAuv1G-91uCkeORY1T5jTDHlpxlPgONblYAkEwvqYSS6W4njf-fH24TcWq9UOxranggRrzNrm_h2zAx6THcjzqKU6ZAOnRWYQcHjEDcoXQJo"
  },
  {
    key: "LEFT",
    label: "3. Hông sườn trái",
    fallback:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuA56dsoEywS4xk2Sbo83070wva8neDu5kIxppoWQE4qaVB1PWi2qYHrNwEPPcYX0eY96-3m1GXvLwGcLfrLXTevpdqKGh41Y3D7Ij97FZ7428lVzY1AwGnyvcGBhkZB_A1qWnEotoYFeTw3TEvcWWPC7vpj-ajylxvrCc57m9rombUdu_8plQX4tGK-McZTXt2ZRygCzjQrzvrE2dRstAoviqjpcgQdaMe3jCVnuYA"
  },
  {
    key: "RIGHT",
    label: "4. Hông sườn phải",
    fallback:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuCFb18Swxd_aoFqA6FWsh6jGjxYahWWEMZMLLFM61eguUtqbMj9_Zg8gcF7iCSMq1_FJi3QHZ9njXkdJ5es2p6r17H_kW0EuFjC4O_YGMQRTkde_mARXxind2CHL4xnMAF6GcBGEAbcIFgnPz2aqAXZeueGuKFzcW6p7tG7tpfgy5AiUTJczrjhNFi8fK6qYWqRkxOiOBYfx1mIOUi95-7nIiI7zHbR95XWE7ZHWGM"
  },
  {
    key: "INTERIOR",
    label: "5. Khoang nội thất VIP",
    fallback:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuDeL4BnA9YH2RVZRTIXP2hObU5EY7R6xHdBfq8N3uIly4t2Lvc3ZVvfxp017x7698AUii2OTZXqcOo436jp5nsBXAkP04S4MPdjPv0FPmosuzKq0XElz5hLO0TkOQe_laKTm6Oe7hJ2gUYB-laQ3nQAglUaHHKZQlwC0CWRmY7o1H2YrHzSaWerZPA8fdke4ud81QHkodrdwX6r40bw6IF7NRdRzgCEaQ8o9K6Q_T0"
  },
  {
    key: "ODOMETER",
    label: "6. Công-tơ-mét & Xăng",
    fallback:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuApZHsPv8mwm3KMeoO6DPxPUYAshaA446FyuoWHqlNZEh-enFkvx4XfpegrjiLSvo4x2wMOuHt0DIQh5d4grtrV8DDWEirZUWCpgFrvfQ0DF90pKYTUxi8cJ7KMk5xcpL9k8VwfIC_ew1Uez0i8AJMHiZFHsXnlWnPhuIA2BdNgTqzLUg5by6jBMJ7lCvcVxTVh9cHdh1M3DB_oCmI_6Nok6MwUOLAmAXzx7DDJiXw"
  }
];

const FALLBACK_VEHICLE_PHOTO =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBa0ksvzXbjw7qDaSMXDu8ufWYVg54zhXX-SvXAiKr2MZZGZpD9orRvkVNSbTN1JOCXlES1Cuyr1M3UVRek6zPazvnRHX-678cs8F7k9a5jLM8E44_qPe_7Iq6SGz41TLYBfYmGg8nvNv2JPVZfJCsax5b1hIFzgMq7oKRvWccErIqCZxPHzcSygreshRutFxsTOZiG0zVdWB8GztyF4nn2T9dPrVRUiKJrPAlzQU8";

const FALLBACK_DRIVER_AVATAR =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuB6EOfDgYGUWPUg8CvgeQjFsfMYSn1-GhRiB2LrOdHdg_Qzf5bLab-ay_q6RBPq24vRxSDyR9stBYsiZuekIAX6lcdO4qXmLgao7LWjMEn-es4Eu1q3uLBKfu2qFyKE8uCmukNsETOLIXkvUQhxPIyr2XvWh37IlmekWaBQj1CSVLR8oPHlhsSNX_DDig9zQIKz-i8518zJLKXiWkdzmckQbJ9Utq03Yb6E5eP696w";

const FALLBACK_CUSTOMER_AVATAR =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDZ52-_t4fJqMDQKfoUnqHewwwFmTXguZwH_8p2ztV3G8VmOk5CAnZZ0dhrBu6nNbk-os2pGGzlbjvwg1icYsLmL2mcCe5uaRiizzwGJnDYW4YJ9d7N26swh54gL39xlK7J3-4TTaS65AJHoRadA-ZHYkPR_ZN2pQtsTyELpzUA9oPApHJcRjpiX_qi85cpx99PsjRChJDXSAcuAE8Chf7g_wTlg1Hsdm528yiIyoU";

const CCCD_FRONT_SAMPLE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuAM3j0zRfWY0zUY2ScWZ2JyooAvHgl_kq2_DpepPCymkIATnCXVlwZVKrsLe36YG-Ol5qB1zLFt8wJ6G-RhvOEpN11btLluBlt1VY7roM2PoVqISY8KfgXg2oOibRj5vwHtzdnYVm1z6vsLi8tqzYkogd5262dA4g5y8GyI51bFxVmjXqcAHuD3y0qqZV4qQl3N1yy8PyqrhgbrSdUH2uwwQbLjNPDhfoE52TAPIq4";

const CCCD_BACK_SAMPLE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBOYxI_AELE0gDmgoMyn5BaMzM09FF7oqbm7kmNq1MGNdiy_1LxqeghgBBHVlUJSFSvJjQ9kdf07pyaq2qHAhgGfGHbWwGJ39-aNRwOH6ZprhlFSk3oO-22AyuQ6puE4ox0FZ3cGIAXSz3d9aKN7BBM0ox3uPpTOhDl1zCgYMy6yPzXUn4F-Mj0nfZXQv04mY6kzS1ePyDwDkoszqWOAMY8F0mjKLPEmYWJ7uVtv8Y";

function stepIndexForStatus(status: string) {
  switch (status) {
    case "PENDING_PAYMENT":
    case "PENDING_APPROVAL":
      return 0;
    case "CONFIRMED":
    case "DRIVER_ASSIGNED":
      return 1;
    case "IN_PROGRESS":
    case "CHECKED_IN":
      return 2;
    case "COMPLETED":
    case "SETTLED":
      return 3;
    default:
      return 0;
  }
}

export function CustomerRentalsTab({
  rentals,
  activeDetail,
  selectedId,
  onSelect,
  onAction,
  busy
}: {
  rentals: RentalBooking[];
  activeDetail: RentalBooking | null | undefined;
  selectedId: string;
  onSelect: (id: string) => void;
  onAction: (path: string, payload: unknown, okMessage: string) => Promise<void>;
  busy: boolean;
}) {
  const [countdownSec, setCountdownSec] = useState(14 * 60 + 35);
  const [handoverTab, setHandoverTab] = useState<"CHECK_IN" | "CHECK_OUT">("CHECK_IN");
  const [payMethodTab, setPayMethodTab] = useState<"VIETQR" | "WALLET" | "CARD">("VIETQR");
  const [extendDays, setExtendDays] = useState<1 | 2 | 3>(1);
  const [showExtendModal, setShowExtendModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showLegalModal, setShowLegalModal] = useState<"CONTRACT" | "VAT" | null>(null);
  const [toast, setToast] = useState("");
  const [sosModal, setSosModal] = useState(false);
  const [sosNote, setSosNote] = useState("Cần hỗ trợ cứu hộ kỹ thuật khẩn cấp tại vị trí hiện tại.");

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdownSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  function pushToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2600);
  }

  function copyValue(val: string, msg: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(val);
    }
    pushToast(msg);
  }

  if (rentals.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-6 lg:px-12 py-12">
        <div className="bg-surface-container-lowest rounded-3xl p-10 text-center shadow-sm space-y-3">
          <span className="material-symbols-outlined text-[42px] text-secondary">luggage</span>
          <h2 className="font-headline-sm text-headline-sm font-bold text-on-surface">
            Bạn chưa có chuyến đi nào
          </h2>
          <p className="text-on-surface-variant text-sm">
            Chọn một mẫu xe sang từ danh mục để bắt đầu hành trình GoRent Prestige.
          </p>
        </div>
      </div>
    );
  }

  const booking = activeDetail ?? rentals.find((r) => r.id === selectedId) ?? rentals[0];
  const currentStep = stepIndexForStatus(booking.status);
  const mins = Math.floor(countdownSec / 60);
  const secs = countdownSec % 60;
  const countdownText =
    countdownSec > 0 ? `${mins < 10 ? "0" : ""}${mins}:${secs < 10 ? "0" : ""}${secs}` : "Hết hạn";

  const inspection =
    booking.inspections?.find((ins) => ins.type === handoverTab) ?? booking.inspections?.[0];

  const pendingPayment = booking.payments?.find((p) => p.status === "PENDING") ?? booking.payments?.[0];
  const vietQr = pendingPayment?.vietQr;

  const baseFee = Number(booking.baseRentalFee || 0);
  const insuranceFee = Number(booking.tripInsuranceFee || 0);
  const serviceFee = Number(booking.platformServiceFee || 0) + Number(booking.deliveryFee || 0);
  const depositAmount = Number(booking.securityDepositAmount || 15_000_000);
  const rentalSubtotal = Number(booking.estimatedRentalTotal || baseFee + insuranceFee + serviceFee);
  const totalTransfer = rentalSubtotal + depositAmount;

  const vehicleName = booking.vehicle
    ? `${booking.vehicle.brand} ${booking.vehicle.model} ${booking.vehicle.year}`
    : booking.customerVehicleInfo
      ? `${booking.customerVehicleInfo.modelName} (Xe của bạn)`
      : "Dịch vụ Tài xế riêng Prestige";
  const dailyRateUnit = Number(booking.vehicle?.dailyRate || 2_450_000);

  return (
    <div className="flex flex-col w-full bg-surface">
      {/* Progress Stepper Header (Stitch KH-05/06/07) */}
      <section className="w-full bg-surface-container-low px-6 lg:px-12 py-8 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-col gap-6">
          {/* Rental Switcher if multiple orders exist */}
          {rentals.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {rentals.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSelect(r.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                    booking.id === r.id
                      ? "bg-primary text-secondary-fixed shadow-sm"
                      : "bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  #{r.bookingCode} • {labels[r.status] ?? r.status}
                </button>
              ))}
            </div>
          )}

          {/* Order ID & Expiration Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-3 py-1 rounded-full bg-surface-container font-label-sm text-label-sm text-secondary uppercase tracking-wider">
                Đơn hàng trực tuyến
              </span>
              <h1 className="font-headline-sm text-headline-sm text-on-surface font-bold tracking-tight">
                Mã đơn: <span className="text-secondary font-headline-sm">#{booking.bookingCode}</span>
              </h1>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary/10 text-secondary font-label-sm text-label-sm">
                <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
                {labels[booking.status] ?? booking.status}
              </span>
            </div>

            {/* Countdown Timer */}
            <div className="flex items-center gap-3 bg-surface-container-lowest px-4 py-2.5 rounded-xl shadow-sm">
              <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-error-container text-error">
                <span className="material-symbols-outlined text-[20px]">timer</span>
              </div>
              <div>
                <div className="font-label-sm text-label-sm text-on-surface-variant">
                  Thời gian giữ xe còn lại
                </div>
                <div className="font-headline-sm text-headline-sm font-bold text-error tracking-tight">
                  {countdownText}
                </div>
              </div>
            </div>
          </div>

          {/* 4-Step Interactive Visual Stepper */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2">
            {[
              { idx: 0, sub: "Giai đoạn 1", title: "Chờ thanh toán" },
              { idx: 1, sub: "Giai đoạn 2", title: "Đã xác nhận cọc" },
              { idx: 2, sub: "Giai đoạn 3", title: "Đang thuê (Check-in)" },
              { idx: 3, sub: "Giai đoạn 4", title: "Hoàn tất & Hoàn cọc" }
            ].map((st) => {
              const isActive = currentStep === st.idx;
              const isDone = currentStep > st.idx;
              return (
                <div
                  key={st.idx}
                  className={`relative p-4 rounded-xl flex items-center gap-3 ${
                    isActive
                      ? "bg-primary text-on-primary shadow-md"
                      : isDone
                        ? "bg-surface-container-lowest text-on-surface shadow-sm"
                        : "bg-surface-container-lowest/70 text-on-surface shadow-sm opacity-80"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-label-md shrink-0 ${
                      isActive
                        ? "bg-secondary text-on-secondary"
                        : isDone
                          ? "bg-secondary/20 text-secondary"
                          : "bg-surface-container text-on-surface-variant"
                    }`}
                  >
                    {isDone ? "✓" : st.idx + 1}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span
                      className={`font-label-sm text-label-sm uppercase tracking-wider ${
                        isActive ? "text-secondary-fixed" : "text-on-surface-variant"
                      }`}
                    >
                      {isActive ? "Bước hiện tại" : st.sub}
                    </span>
                    <span className="font-title-md text-title-md truncate font-semibold">
                      {st.title}
                    </span>
                  </div>
                  {isActive && st.idx < 3 && (
                    <div className="absolute -right-2 hidden md:block w-4 h-4 bg-primary rotate-45 z-10" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <div className="w-full max-w-7xl mx-auto px-6 lg:px-12 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN (60% ~ 7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Vehicle & Handover Master Card */}
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-md relative overflow-hidden">
              <div className="flex flex-col sm:flex-row gap-6 items-start">
                <div className="relative w-full sm:w-56 h-40 rounded-xl overflow-hidden shadow-sm flex-shrink-0 bg-surface-container">
                  <img
                    src={booking.vehicle?.images?.[0]?.imageUrl || FALLBACK_VEHICLE_PHOTO}
                    alt={vehicleName}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2.5 py-1 rounded-full bg-primary/90 text-on-primary font-label-sm text-label-sm backdrop-blur-md">
                    {booking.vehicle?.vehicleType.name || "Chauffeur VIP"}
                  </span>
                </div>

                <div className="flex-1 space-y-3 min-w-0 w-full">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-headline-sm text-headline-sm text-on-surface font-bold tracking-tight">
                        {vehicleName}
                      </h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                        {booking.vehicle?.color || "Màu đen Onyx"} •{" "}
                        {booking.vehicle?.transmission === "MANUAL" ? "Số sàn" : "Tự động 8 cấp"} •{" "}
                        {booking.rentalMode === "WITH_DRIVER"
                          ? "Kèm tài xế"
                          : booking.rentalMode === "DRIVER_ONLY"
                            ? "Tài xế riêng"
                            : "Tự lái Prestige"}
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-lg bg-surface-container font-label-md text-label-md font-bold tracking-wide text-on-surface shrink-0">
                      {booking.vehicle?.plateNumber ||
                        booking.customerVehicleInfo?.licensePlate ||
                        "51K-928.34"}
                    </span>
                  </div>

                  {/* Security PIN Handover Notice */}
                  <div className="bg-surface-container-low p-3.5 rounded-xl flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-secondary/15 flex items-center justify-center text-secondary flex-shrink-0">
                        <span className="material-symbols-outlined text-[20px]">shield</span>
                      </div>
                      <div>
                        <div className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wide">
                          Mã PIN nhận xe bảo mật
                        </div>
                        <div className="font-body-sm text-body-sm text-on-surface">
                          Cung cấp cho nhân viên bàn giao tại điểm hẹn
                        </div>
                      </div>
                    </div>
                    <div className="bg-primary text-secondary-fixed font-headline-sm text-headline-sm px-4 py-1.5 rounded-xl tracking-widest font-bold shadow-inner">
                      {booking.startPin || "8892"}
                    </div>
                  </div>

                  {/* Pickup Schedule summary */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="bg-surface-container p-2.5 rounded-lg">
                      <span className="block font-label-sm text-label-sm text-on-surface-variant">
                        Thời gian nhận
                      </span>
                      <span className="font-title-md text-title-md text-on-surface font-semibold">
                        {date(booking.pickupAt)}
                      </span>
                    </div>
                    <div className="bg-surface-container p-2.5 rounded-lg">
                      <span className="block font-label-sm text-label-sm text-on-surface-variant">
                        Thời gian trả
                      </span>
                      <span className="font-title-md text-title-md text-on-surface font-semibold">
                        {date(booking.returnAt)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Chauffeur / Vehicle Host Profile */}
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-md">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-title-lg text-title-lg text-on-surface font-bold">
                  Chuyên viên bàn giao &amp; Tài xế
                </h3>
                <span className="inline-flex items-center gap-1 text-secondary font-label-md text-label-md font-bold">
                  <span className="material-symbols-outlined text-[18px]">verified</span> Đối tác
                  chuẩn 5★
                </span>
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-surface-container-low p-4 rounded-xl">
                <div className="flex items-center gap-4">
                  <div className="relative">
                    <img
                      src={booking.driver?.user.avatarUrl || FALLBACK_DRIVER_AVATAR}
                      alt="Chauffeur"
                      className="w-14 h-14 rounded-full object-cover shadow-sm"
                    />
                    <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-surface-container-lowest" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-title-md text-title-md text-on-surface font-bold">
                        {booking.driver?.user.fullName ||
                          booking.owner?.businessName ||
                          booking.owner?.user?.fullName ||
                          "Nguyễn Hữu Thắng"}
                      </h4>
                      <span className="inline-flex items-center gap-0.5 text-secondary text-label-sm font-bold bg-secondary/15 px-2 py-0.5 rounded-full">
                        ★ {Number(booking.driver?.ratingAvg || booking.owner?.ratingAvg || 4.98).toFixed(2)}
                      </span>
                    </div>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                      Số điện thoại liên hệ:{" "}
                      <strong className="text-on-surface font-medium">
                        {booking.driver?.user.phone || "0908.xxx.889"}
                      </strong>
                    </p>
                    <p className="font-label-sm text-label-sm text-on-surface-variant">
                      Kinh nghiệm 8 năm • Đã hoàn thành {booking.driver?.totalRentals || 620}+ chuyến
                      đi
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => pushToast("Đã mở kênh Chat nội bộ với chuyên viên bàn giao!")}
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-surface-container text-on-surface hover:bg-surface-container-high transition-colors font-label-md text-label-md font-semibold cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px] text-secondary">chat</span>
                    Nhắn tin Chat sàn
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      pushToast(
                        `Đang kết nối tổng đài ẩn số tới ${booking.driver?.user.phone || "0908.xxx.889"}...`
                      )
                    }
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-on-primary hover:bg-primary/90 transition-colors font-label-md text-label-md font-semibold cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">call</span>
                    Gọi điện thoại
                  </button>
                </div>
              </div>
            </div>

            {/* Electronic Contract & Legal Documents */}
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-md">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-title-lg text-title-lg text-on-surface font-bold">
                    Hồ sơ pháp lý &amp; Hợp đồng
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Hợp đồng điện tử ký số VNPT-CA có giá trị pháp lý tương đương văn bản công chứng
                  </p>
                </div>
                <span className="material-symbols-outlined text-[24px] text-secondary">
                  assignment_turned_in
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLegalModal("CONTRACT")}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-surface-container hover:bg-surface-container-high transition-colors text-left group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
                      <span className="material-symbols-outlined text-[22px]">description</span>
                    </div>
                    <div>
                      <span className="block font-title-md text-title-md text-on-surface font-medium">
                        Hợp đồng điện tử
                      </span>
                      <span className="font-label-sm text-label-sm text-on-surface-variant">
                        PDF • Đã ký số bảo mật
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-on-surface-variant group-hover:text-primary text-[20px]">
                    download
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowLegalModal("VAT")}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-surface-container hover:bg-surface-container-high transition-colors text-left group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-surface-container-highest flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
                      <span className="material-symbols-outlined text-[22px]">receipt_long</span>
                    </div>
                    <div>
                      <span className="block font-title-md text-title-md text-on-surface font-medium">
                        Hóa đơn VAT điện tử
                      </span>
                      <span className="font-label-sm text-label-sm text-on-surface-variant">
                        {booking.invoice?.invoiceNumber || "XML & PDF hóa đơn đỏ"}
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-on-surface-variant group-hover:text-primary text-[20px]">
                    visibility
                  </span>
                </button>
              </div>
            </div>

            {/* Vehicle Handover Inspection Protocol (Check-in / Check-out Tab) */}
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-md space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-title-lg text-title-lg text-on-surface font-bold">
                    Biên bản bàn giao xe thực tế
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">
                    Hình ảnh xác nhận độ chuẩn xác hiện trạng thân vỏ và nội thất
                  </p>
                </div>
                <div className="inline-flex p-1 bg-surface-container rounded-xl">
                  <button
                    type="button"
                    onClick={() => setHandoverTab("CHECK_IN")}
                    className={`px-3.5 py-1.5 rounded-lg font-label-md text-label-md transition-all cursor-pointer ${
                      handoverTab === "CHECK_IN"
                        ? "bg-surface-container-lowest shadow-sm font-bold text-on-surface"
                        : "text-on-surface-variant hover:text-on-surface font-medium"
                    }`}
                  >
                    Biên bản Check-in (Nhận xe)
                  </button>
                  <button
                    type="button"
                    onClick={() => setHandoverTab("CHECK_OUT")}
                    className={`px-3.5 py-1.5 rounded-lg font-label-md text-label-md transition-all cursor-pointer ${
                      handoverTab === "CHECK_OUT"
                        ? "bg-surface-container-lowest shadow-sm font-bold text-on-surface"
                        : "text-on-surface-variant hover:text-on-surface font-medium"
                    }`}
                  >
                    Biên bản Check-out (Trả xe)
                  </button>
                </div>
              </div>

              {/* Inspection Vehicle Real-Photo Grid (6 Slots) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {HANDOVER_ANGLES.map((slot, idx) => {
                  const uploadedUrl = inspection?.photos?.[idx]?.fileUrl || slot.fallback;
                  const topBadge =
                    slot.key === "ODOMETER"
                      ? `${(inspection?.odometerKm || 24150).toLocaleString("vi-VN")} km`
                      : "Chuẩn";
                  return (
                    <div
                      key={slot.key}
                      className="group relative rounded-xl overflow-hidden aspect-[4/3] bg-surface-container"
                    >
                      <img
                        src={uploadedUrl}
                        alt={slot.label}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-primary/80 via-transparent to-transparent flex items-end p-2.5">
                        <span className="text-on-primary font-label-sm text-label-sm font-medium">
                          {slot.label}
                        </span>
                      </div>
                      <span
                        className={`absolute top-2 right-2 px-1.5 py-0.5 rounded font-label-sm text-[10px] ${
                          slot.key === "ODOMETER"
                            ? "bg-secondary text-on-secondary font-bold"
                            : "bg-surface-container-lowest/80 text-on-surface backdrop-blur-sm"
                        }`}
                      >
                        {topBadge}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Handover Technical Metrics Card */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-surface-container-low rounded-xl">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-primary">
                    <span className="material-symbols-outlined text-[20px]">speed</span>
                  </div>
                  <div>
                    <span className="block font-label-sm text-label-sm text-on-surface-variant">
                      ODO lúc giao
                    </span>
                    <span className="font-title-md text-title-md text-on-surface font-bold">
                      {(inspection?.odometerKm || 24150).toLocaleString("vi-VN")} km
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-primary">
                    <span className="material-symbols-outlined text-[20px]">local_gas_station</span>
                  </div>
                  <div>
                    <span className="block font-label-sm text-label-sm text-on-surface-variant">
                      Mức nhiên liệu
                    </span>
                    <span className="font-title-md text-title-md text-on-surface font-bold">
                      {inspection?.fuelLevelPct || 85}% dung tích
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-emerald-600">
                    <span className="material-symbols-outlined text-[20px]">verified</span>
                  </div>
                  <div>
                    <span className="block font-label-sm text-label-sm text-on-surface-variant">
                      Tình trạng thân vỏ
                    </span>
                    <span className="font-title-md text-title-md text-emerald-700 font-bold">
                      {inspection?.conditionNotes || "Không trầy xước"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Surcharge Notice & Online Signature Action */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-secondary text-[20px]">info</span>
                  <span className="font-body-sm text-body-sm text-on-surface-variant">
                    Phụ phí phát sinh hiện tại:{" "}
                    <strong className="text-on-surface font-bold">
                      {money(booking.extraChargesTotal || 0)}
                    </strong>{" "}
                    (Chưa quá giờ/km)
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (inspection && !inspection.customerConfirmedAt) {
                      void onAction(
                        `/rentals/${booking.id}/inspections/${inspection.id}/confirm`,
                        {},
                        "Đã ký xác nhận biên bản bàn giao điện tử!"
                      );
                    } else {
                      pushToast("Biên bản bàn giao đã được ký xác nhận điện tử!");
                    }
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-primary text-on-primary hover:bg-primary/90 transition-colors font-label-md text-label-md font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px] text-secondary">draw</span>
                  {inspection?.customerConfirmedAt
                    ? "Đã ký xác nhận bàn giao ✓"
                    : "Ký xác nhận Biên bản bàn giao online"}
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (40% ~ 5 cols) - VietQR Payment & Fast Actions */}
          <div className="lg:col-span-5 space-y-6">
            {/* Payment Gateway Box */}
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-xl relative overflow-hidden">
              {/* Method Selection Tabs */}
              <div className="mb-5">
                <div className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider mb-2">
                  Phương thức thanh toán
                </div>
                <div className="grid grid-cols-3 gap-1 bg-surface-container p-1 rounded-xl">
                  {[
                    { id: "VIETQR" as const, label: "VietQR 24/7" },
                    { id: "WALLET" as const, label: "Ví GoRent" },
                    { id: "CARD" as const, label: "Thẻ Quốc tế" }
                  ].map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPayMethodTab(pm.id)}
                      className={`py-2 px-1 text-center rounded-lg font-label-sm text-label-sm transition-all cursor-pointer ${
                        payMethodTab === pm.id
                          ? "bg-surface-container-lowest text-on-surface font-bold shadow-sm"
                          : "text-on-surface-variant hover:text-on-surface font-medium"
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* VietQR Interactive Box Standard NAPAS 247 */}
              <div className="bg-surface-container-low rounded-xl p-5 shadow-inner space-y-4">
                <div className="flex items-center justify-between pb-3 border-b-0">
                  <div className="flex items-center gap-2">
                    <span className="font-headline-sm text-title-lg font-extrabold tracking-tighter text-blue-900">
                      Viet<span className="text-red-600">QR</span>
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 tracking-wider">
                      NAPAS 24/7
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-right">
                    <span className="font-label-sm text-label-sm text-on-surface font-semibold">
                      Vietcombank
                    </span>
                    <div className="w-6 h-6 rounded bg-emerald-700 text-white flex items-center justify-center font-bold text-[10px]">
                      VCB
                    </div>
                  </div>
                </div>

                {/* Dynamic QR Code Display */}
                <div className="flex flex-col items-center justify-center p-4 bg-surface-container-lowest rounded-xl shadow-sm">
                  {vietQr?.qrUrl ? (
                    <img
                      src={vietQr.qrUrl}
                      alt="VietQR Payment"
                      className="w-48 h-48 sm:w-56 sm:h-56 object-contain rounded-lg"
                    />
                  ) : (
                    <div className="relative p-2 bg-surface-container-lowest rounded-lg">
                      <svg
                        className="w-48 h-48 sm:w-56 sm:h-56"
                        fill="none"
                        viewBox="0 0 200 200"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <rect fill="#0F172A" height="50" rx="6" width="50" x="10" y="10" />
                        <rect fill="#FFFFFF" height="34" rx="4" width="34" x="18" y="18" />
                        <rect fill="#0F172A" height="22" rx="3" width="22" x="24" y="24" />
                        <rect fill="#0F172A" height="50" rx="6" width="50" x="140" y="10" />
                        <rect fill="#FFFFFF" height="34" rx="4" width="34" x="148" y="18" />
                        <rect fill="#0F172A" height="22" rx="3" width="22" x="154" y="24" />
                        <rect fill="#0F172A" height="50" rx="6" width="50" x="10" y="140" />
                        <rect fill="#FFFFFF" height="34" rx="4" width="34" x="18" y="148" />
                        <rect fill="#0F172A" height="22" rx="3" width="22" x="24" y="154" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="70" y="14" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="86" y="14" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="102" y="14" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="118" y="14" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="70" y="30" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="110" y="30" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="126" y="30" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="14" y="70" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="30" y="70" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="54" y="70" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="70" y="70" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="86" y="70" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="110" y="70" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="134" y="70" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="150" y="70" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="174" y="70" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="70" y="86" />
                        <rect fill="#775a19" height="8" rx="2" width="8" x="94" y="86" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="126" y="86" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="166" y="86" />
                        <circle cx="100" cy="100" fill="#FFFFFF" r="18" stroke="#0F172A" strokeWidth="2" />
                        <circle cx="100" cy="100" fill="#0F172A" r="14" />
                        <path
                          d="M96 95L104 95M100 95L100 106M96 106L104 106"
                          stroke="#fed488"
                          strokeLinecap="round"
                          strokeWidth="2"
                        />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="70" y="118" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="86" y="118" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="118" y="118" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="142" y="118" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="166" y="118" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="70" y="138" />
                        <rect fill="#775a19" height="8" rx="2" width="8" x="94" y="138" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="110" y="138" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="134" y="138" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="150" y="138" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="174" y="138" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="70" y="158" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="86" y="158" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="110" y="158" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="126" y="158" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="158" y="158" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="174" y="158" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="70" y="174" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="94" y="174" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="118" y="174" />
                        <rect fill="#0F172A" height="8" rx="2" width="8" x="142" y="174" />
                      </svg>
                    </div>
                  )}
                  <div className="mt-2 text-center">
                    <span className="font-body-sm text-body-sm text-on-surface-variant">
                      Mở ứng dụng Ngân hàng quét QR để thanh toán tức thì
                    </span>
                  </div>
                </div>

                {/* Transfer Meta Details with Copy buttons */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between text-body-sm">
                    <span className="text-on-surface-variant font-body-sm">Tên thụ hưởng:</span>
                    <span className="font-label-md text-label-md text-on-surface font-bold">
                      {vietQr?.accountName || "CONG TY CP GORENT VIET NAM"}
                    </span>
                  </div>

                  <div className="p-3 bg-surface-container rounded-xl flex items-center justify-between">
                    <div>
                      <span className="block font-label-sm text-label-sm text-on-surface-variant">
                        Tổng thanh toán (Xe + Cọc)
                      </span>
                      <span className="font-headline-sm text-headline-sm font-bold text-secondary">
                        {money(vietQr?.amount ?? totalTransfer)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block font-label-sm text-label-sm text-on-surface-variant">
                        Tiền cọc hoàn trả
                      </span>
                      <span className="font-label-md text-label-md text-on-surface font-semibold">
                        {money(depositAmount)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-2.5 bg-surface-container-lowest rounded-xl">
                    <div>
                      <span className="block font-label-sm text-label-sm text-on-surface-variant">
                        Số tài khoản Vietcombank
                      </span>
                      <span className="font-title-md text-title-md font-bold text-on-surface tracking-wider">
                        {vietQr?.accountNumber || "998822008892"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyValue(vietQr?.accountNumber || "998822008892", "Đã sao chép STK!")
                      }
                      className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm font-bold transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">content_copy</span>
                      Sao chép
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-2.5 bg-surface-container-lowest rounded-xl">
                    <div>
                      <span className="block font-label-sm text-label-sm text-on-surface-variant">
                        Nội dung chuyển khoản (bắt buộc)
                      </span>
                      <span className="font-title-md text-title-md font-bold text-secondary tracking-wider">
                        {vietQr?.reference || `GR ${booking.bookingCode}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyValue(
                          vietQr?.reference || `GR ${booking.bookingCode}`,
                          "Đã sao chép nội dung!"
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm font-bold transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">content_copy</span>
                      Sao chép
                    </button>
                  </div>

                  {/* Listening Status Pulsing */}
                  <div className="p-3 rounded-xl bg-surface-container-lowest flex items-center gap-3">
                    <div className="relative flex items-center justify-center">
                      <span className="w-3 h-3 rounded-full bg-secondary" />
                      <span className="absolute w-5 h-5 rounded-full bg-secondary/40 animate-ping" />
                    </div>
                    <div className="font-body-sm text-body-sm text-on-surface-variant">
                      <strong className="text-on-surface font-semibold">
                        Đang lắng nghe thanh toán tự động...
                      </strong>{" "}
                      Hệ thống sẽ xác nhận hoàn tất trong vòng 5 giây sau khi nhận tiền.
                    </div>
                  </div>

                  {booking.status === "PENDING_PAYMENT" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onAction(
                          `/rentals/${booking.id}/pay`,
                          { method: payMethodTab === "WALLET" ? "WALLET" : "VIETQR" },
                          "Thanh toán đơn thuê thành công!"
                        )
                      }
                      className="w-full py-3 rounded-xl bg-primary text-secondary-fixed font-label-md text-sm font-bold shadow-md hover:bg-inverse-surface transition-all cursor-pointer disabled:opacity-60"
                    >
                      Xác nhận đã thanh toán ({payMethodTab === "WALLET" ? "Ví GoRent" : "VietQR"})
                    </button>
                  )}
                </div>
              </div>

              {/* Fast Action Buttons Strip */}
              <div className="mt-6 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowExtendModal(true)}
                  className="w-full py-3 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md text-label-md font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-secondary text-[20px]">
                    calendar_add_on
                  </span>
                  Gia hạn thêm ngày thuê
                </button>
                <button
                  type="button"
                  onClick={() => setShowCancelModal(true)}
                  className="w-full py-3 px-4 rounded-xl bg-surface-container-lowest hover:bg-surface-container text-on-surface-variant hover:text-on-surface font-label-md text-label-md font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">cancel</span>
                  Hủy đơn thuê (Chính sách hoàn cọc)
                </button>
                <button
                  type="button"
                  onClick={() => setSosModal(true)}
                  className="w-full py-3 px-4 rounded-xl bg-error text-on-error hover:bg-error/90 font-label-md text-label-md font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-error/20 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">fmd_bad</span>
                  BÁO CÁO SỰ CỐ / CỨU HỘ KHẨN CẤP 24/7
                </button>
              </div>
            </div>

            {/* Rental Breakdown Details Card */}
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-md space-y-4">
              <h4 className="font-title-md text-title-md text-on-surface font-bold">
                Chi tiết cơ cấu giá thuê
              </h4>
              <div className="space-y-2 text-body-sm">
                <div className="flex justify-between text-on-surface-variant">
                  <span>Đơn giá thuê cơ bản:</span>
                  <span className="font-medium text-on-surface">{money(baseFee)}</span>
                </div>
                <div className="flex justify-between text-on-surface-variant">
                  <span>Bảo hiểm vật chất 2 chiều (Cao cấp):</span>
                  <span className="font-medium text-on-surface">{money(insuranceFee)}</span>
                </div>
                <div className="flex justify-between text-on-surface-variant">
                  <span>Phí dịch vụ nền tảng &amp; giao xe tận nơi:</span>
                  <span className="font-medium text-on-surface">{money(serviceFee)}</span>
                </div>
                <div className="flex justify-between text-on-surface-variant">
                  <span>Tiền cọc tài sản (Hoàn lại 100% khi trả xe):</span>
                  <span className="font-medium text-on-surface">{money(depositAmount)}</span>
                </div>
                <div className="pt-2 flex justify-between font-title-md text-title-md text-on-surface font-bold">
                  <span>Tổng cần chuyển khoản:</span>
                  <span className="text-secondary font-bold">{money(totalTransfer)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Extend Rental Duration Modal */}
      {showExtendModal && (
        <div className="fixed inset-0 z-50 bg-primary/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-title-lg text-title-lg text-on-surface font-bold">
                Gia hạn thời gian thuê
              </h3>
              <button
                type="button"
                onClick={() => setShowExtendModal(false)}
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Xe {vehicleName} hiện đang trống lịch tiếp nối. Chọn số ngày muốn kéo dài:
            </p>
            <div className="grid grid-cols-3 gap-2">
              {([1, 2, 3] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setExtendDays(days)}
                  className={`p-3 rounded-xl font-title-md text-title-md font-bold text-center cursor-pointer transition-all ${
                    extendDays === days
                      ? "bg-secondary/20 text-secondary ring-1 ring-secondary"
                      : "bg-surface-container hover:bg-secondary/10 text-on-surface"
                  }`}
                >
                  +{days} Ngày
                  <br />
                  <span className="text-label-sm font-normal text-on-surface-variant">
                    +{Math.round((dailyRateUnit * days) / 1000).toLocaleString("vi-VN")}k
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowExtendModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-surface-container font-label-md text-label-md font-bold text-on-surface cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const newReturnAt = new Date(
                    new Date(booking.returnAt).getTime() + extendDays * 86_400_000
                  ).toISOString();
                  void onAction(
                    `/rentals/${booking.id}/extend`,
                    { newReturnAt, note: `Gia hạn thêm ${extendDays} ngày` },
                    `Đã gửi yêu cầu gia hạn thêm ${extendDays} ngày!`
                  );
                  setShowExtendModal(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary font-label-md text-label-md font-bold cursor-pointer"
              >
                Xác nhận gia hạn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Rental Policy Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 bg-primary/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-title-lg text-title-lg text-error font-bold flex items-center gap-2">
                <span className="material-symbols-outlined">warning</span> Chính sách hủy đơn
              </h3>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Quy định hoàn tiền cọc &amp; phí thuê của GoRent Prestige theo mốc thời gian:
            </p>
            <div className="space-y-2 text-body-sm">
              <div className="p-3 rounded-xl bg-surface-container-low flex justify-between items-center">
                <span className="text-on-surface font-medium">Hủy trước 48h nhận xe:</span>
                <span className="font-bold text-emerald-700">Hoàn 100% tiền cọc &amp; giá thuê</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low flex justify-between items-center">
                <span className="text-on-surface font-medium">Hủy từ 24h - 48h nhận xe:</span>
                <span className="font-bold text-secondary">Hoàn tiền cọc, trừ 30% giá thuê</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low flex justify-between items-center">
                <span className="text-on-surface font-medium">Hủy dưới 24h nhận xe:</span>
                <span className="font-bold text-error">Hoàn tiền cọc, trừ 100% giá thuê</span>
              </div>
            </div>
            <div className="flex items-center gap-3 pt-3">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-surface-container font-label-md text-label-md font-bold text-on-surface cursor-pointer"
              >
                Giữ lại đơn thuê
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void onAction(
                    `/rentals/${booking.id}/cancel`,
                    { reason: "Khách hàng yêu cầu hủy đơn trên cổng Prestige" },
                    "Đã gửi yêu cầu hủy đơn thuê!"
                  );
                  setShowCancelModal(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-error text-on-error font-label-md text-label-md font-bold cursor-pointer"
              >
                Xác nhận hủy đơn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Emergency SOS Modal */}
      {sosModal && (
        <div className="fixed inset-0 z-50 bg-primary/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-title-lg text-error font-bold flex items-center gap-2">
              <span className="material-symbols-outlined">fmd_bad</span> Kích hoạt Cứu hộ SOS 24/7
            </h3>
            <p className="text-xs text-on-surface-variant">
              Trung tâm Điều hành GoRent sẽ gọi lại trong vòng 60 giây và điều phối xe cứu hộ / xe
              thay thế gần nhất tới tọa độ của bạn.
            </p>
            <textarea
              rows={3}
              value={sosNote}
              onChange={(e) => setSosNote(e.target.value)}
              className="w-full p-3 rounded-xl bg-surface-container-low text-sm text-on-surface"
            />
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setSosModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-surface-container font-bold text-sm cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  setSosModal(false);
                  pushToast("Tín hiệu SOS đã phát tới Điều hành 24/7 — Hotline 1900 8899!");
                }}
                className="flex-1 py-2.5 rounded-xl bg-error text-on-error font-bold text-sm cursor-pointer"
              >
                Phát tín hiệu SOS ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legal Contract / VAT Invoice Modal */}
      {showLegalModal && (
        <div className="fixed inset-0 z-50 bg-primary/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-title-lg font-bold text-on-surface">
                {showLegalModal === "CONTRACT"
                  ? `Hợp đồng điện tử — #${booking.bookingCode}`
                  : `Hóa đơn VAT điện tử — ${booking.invoice?.invoiceNumber || booking.bookingCode}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowLegalModal(null)}
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-4 rounded-xl bg-surface-container-low space-y-2 text-xs text-on-surface">
              <p>
                <strong>Bên cho thuê:</strong> Công ty Cổ phần GoRent Mobility Việt Nam (MST:
                0318294022)
              </p>
              <p>
                <strong>Khách thuê:</strong> {booking.customer.fullName} ({booking.customer.phone})
              </p>
              <p>
                <strong>Phương tiện:</strong> {vehicleName}
              </p>
              <p>
                <strong>Tổng giá trị hợp đồng:</strong> {money(booking.invoice?.total ?? totalTransfer)}{" "}
                (đã gồm VAT {Number(booking.vatRate || 8)}%)
              </p>
              <p>
                <strong>Chữ ký số VNPT-CA:</strong> Hợp lệ &amp; Đã lưu trữ toàn vẹn
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  pushToast("Đã tải bản PDF ký số!");
                  setShowLegalModal(null);
                }}
                className="px-4 py-2 rounded-xl bg-primary text-secondary-fixed font-bold text-xs cursor-pointer"
              >
                Tải bản PDF ký số
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-primary text-on-primary font-label-md text-label-md shadow-xl flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-secondary">check_circle</span>
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export function CustomerKycTab({
  docs,
  wallet,
  onSubmit,
  onReloadWallet,
  busy
}: {
  docs: CustomerDocument[];
  wallet?: CustomerWallet | null;
  onSubmit: (e: FormEvent<HTMLFormElement>) => Promise<void>;
  onReloadWallet?: () => Promise<void>;
  busy: boolean;
}) {
  const { auth } = useLive();
  const [segment, setSegment] = useState<"KYC" | "WALLET" | "SECURITY">("KYC");
  const [docTypeSubmit, setDocTypeSubmit] = useState<"DRIVER_LICENSE" | "IDENTITY">("DRIVER_LICENSE");
  const [frontFileName, setFrontFileName] = useState("GPLX_MatTruoc_Prestige.jpg");
  const [backFileName, setBackFileName] = useState("Chưa tải lên tệp");
  const [topupAmount, setTopupAmount] = useState("2000000");
  const [showTopupBox, setShowTopupBox] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [topupQrUrl, setTopupQrUrl] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");

  const identityDoc = docs.find((d) => d.type === "IDENTITY");
  const licenseDoc = docs.find((d) => d.type === "DRIVER_LICENSE");
  const approvedCount = [identityDoc, licenseDoc].filter((d) => d?.status === "APPROVED").length;
  const userName = auth?.user?.fullName || "Trần Hoàng Long";

  async function handleQuickTopup() {
    setWalletBusy(true);
    setFeedbackMsg("");
    try {
      const res = await apiRequest<{ qrUrl?: string }>("/customers/me/wallet/topup", {
        method: "POST",
        body: JSON.stringify({ amount: Number(topupAmount) || 2_000_000 })
      });
      if (res?.qrUrl) setTopupQrUrl(res.qrUrl);
      setFeedbackMsg("Đã tạo yêu cầu nạp ví Escrow qua VietQR!");
      if (onReloadWallet) await onReloadWallet();
    } catch (err) {
      setFeedbackMsg((err as Error).message);
    } finally {
      setWalletBusy(false);
    }
  }

  async function handleQuickWithdraw() {
    setWalletBusy(true);
    setFeedbackMsg("");
    try {
      await mutate("/customers/me/wallet/withdraw", { amount: Number(topupAmount) || 500_000 });
      setFeedbackMsg("Đã gửi lệnh rút tiền về tài khoản ngân hàng liên kết!");
      if (onReloadWallet) await onReloadWallet();
    } catch (err) {
      setFeedbackMsg((err as Error).message);
    } finally {
      setWalletBusy(false);
    }
  }

  return (
    <div className="flex flex-col w-full bg-surface">
      {/* Top Profile Header & Breadcrumb Ribbon (Stitch KH-02/11) */}
      <section className="w-full bg-surface-container-low pt-8 pb-6 border-b-0">
        <div className="max-w-7xl mx-auto px-6 lg:px-12">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-2 text-on-surface-variant font-label-md text-label-md">
              <span>Trang chủ</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              <span>Tài khoản của tôi</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              <span className="text-on-surface font-semibold">Hồ sơ cá nhân &amp; KYC</span>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-container-highest/80 backdrop-blur-md text-secondary font-label-sm text-label-sm">
              <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
              <span>Hệ thống bảo mật GoRent Shield™ 256-bit</span>
            </div>
          </div>

          {/* Main Profile Summary Card */}
          <div className="relative overflow-hidden rounded-3xl bg-surface-container-lowest p-8 lg:p-10 shadow-xl">
            <div className="absolute -right-20 -top-20 w-80 h-80 rounded-full bg-secondary-fixed/20 blur-3xl pointer-events-none" />
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
                <div className="relative">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden ring-4 ring-surface-container-high shadow-lg">
                    <img
                      src={auth?.user?.avatarUrl || FALLBACK_CUSTOMER_AVATAR}
                      alt={userName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div
                    className="absolute -bottom-2 -right-2 flex items-center justify-center w-8 h-8 rounded-full bg-primary text-secondary-fixed shadow-md"
                    title="Đã xác minh KYC"
                  >
                    <span className="material-symbols-outlined ms-fill text-[18px]">verified</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight">
                      {userName}
                    </h1>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-sm text-label-sm shadow-sm">
                      <span className="material-symbols-outlined ms-fill text-[15px]">
                        workspace_premium
                      </span>
                      <span>GoRent Gold Prestige</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-label-sm">
                      Cấp độ KYC: {Math.max(approvedCount, 1)}/2
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-y-1.5 gap-x-6 text-on-surface-variant font-body-sm text-body-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-secondary">mail</span>
                      {auth?.user?.email || "hoanglong.tran@example.com"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-secondary">
                        phone_iphone
                      </span>
                      {auth?.user?.phone || "0918 ••• 888"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-secondary">
                        calendar_today
                      </span>
                      Gia nhập: Tháng 03/2023
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-4 lg:pt-0">
                <div className="hidden sm:flex flex-col items-end pr-4 text-right">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                    Hạn mức bảo lãnh thuê
                  </span>
                  <span className="font-headline-sm text-headline-sm text-on-surface font-bold">
                    120.000.000đ
                  </span>
                  <span className="font-body-sm text-body-sm text-secondary">
                    Miễn cọc tiền mặt với xe sang
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSegment("KYC")}
                  className="px-5 py-3 rounded-xl bg-primary text-on-primary hover:bg-surface-tint font-label-md text-label-md transition-all flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">edit_note</span>
                  <span>Chỉnh sửa hồ sơ</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Horizontal Navigation Tabs (Sticky Segment Bar) */}
      <section className="sticky top-20 z-40 bg-surface/90 backdrop-blur-xl shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <div className="max-w-7xl mx-auto px-6 lg:px-12">
          <div className="flex items-center gap-2 overflow-x-auto py-3 no-scrollbar">
            <button
              type="button"
              onClick={() => setSegment("KYC")}
              className={`relative px-5 py-2.5 rounded-xl font-label-md text-label-md whitespace-nowrap flex items-center gap-2 cursor-pointer transition-all ${
                segment === "KYC"
                  ? "bg-primary text-on-primary shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              }`}
            >
              <span className="material-symbols-outlined text-[18px] text-secondary-fixed">
                shield_person
              </span>
              <span>Xác minh danh tính KYC</span>
              {licenseDoc?.status !== "APPROVED" && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-sm text-[10px] ml-1">
                  Cần bổ sung GPLX
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSegment("WALLET")}
              className={`px-5 py-2.5 rounded-xl font-label-md text-label-md whitespace-nowrap cursor-pointer transition-colors ${
                segment === "WALLET"
                  ? "bg-primary text-on-primary shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              }`}
            >
              Ví &amp; Lịch sử giao dịch
            </button>

            <button
              type="button"
              onClick={() => setSegment("SECURITY")}
              className={`px-5 py-2.5 rounded-xl font-label-md text-label-md whitespace-nowrap cursor-pointer transition-colors ${
                segment === "SECURITY"
                  ? "bg-primary text-on-primary shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              }`}
            >
              Cài đặt bảo mật
            </button>
          </div>
        </div>
      </section>

      {/* Main Verification Workspace Content */}
      <section className="w-full py-10 lg:py-14">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 space-y-10">
          {/* Status Hero Notification Banner */}
          <div className="relative overflow-hidden rounded-2xl bg-surface-container-high p-6 lg:p-7 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 relative z-10">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0 shadow-sm">
                  <span className="material-symbols-outlined text-[24px]">pending_actions</span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-title-md text-title-md text-on-surface font-bold">
                      {licenseDoc?.status === "APPROVED"
                        ? "Tiến trình xác thực KYC: Hoàn tất toàn phần Cấp 2"
                        : "Tiến trình xác thực KYC: Đang chờ bổ sung Giấy phép lái xe"}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-secondary animate-ping" />
                  </div>
                  <p className="font-body-md text-body-md text-on-surface-variant max-w-3xl">
                    Căn cước công dân gắn chip của bạn đã được xác minh thành công (Cấp 1). Để kích
                    hoạt tính năng{" "}
                    <span className="font-semibold text-on-surface">
                      Thuê xe tự lái phân khúc cao cấp
                    </span>
                    , vui lòng cung cấp ảnh chụp GPLX hợp lệ còn hạn.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider hidden lg:block">
                  Thời gian duyệt dự kiến: &lt; 15 phút
                </span>
              </div>
            </div>
          </div>

          {feedbackMsg && (
            <div className="p-4 rounded-xl bg-surface-container-lowest shadow-sm text-sm font-semibold text-secondary">
              {feedbackMsg}
            </div>
          )}

          {/* 2-Column Split: Document Inspection & Submission Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Left Side (7 Cols): The Two Primary KYC Document Modules */}
            <div className="lg:col-span-7 space-y-10">
              {/* Area 1: Verified CCCD / CMND Section */}
              <div className="rounded-3xl bg-surface-container-lowest p-7 lg:p-9 shadow-md space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface">
                      <span className="material-symbols-outlined text-[22px]">badge</span>
                    </div>
                    <div>
                      <h2 className="font-title-lg text-title-lg text-on-surface font-bold">
                        1. Căn cước công dân gắn chip (CCCD/CMND)
                      </h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        Hồ sơ định danh cá nhân bắt buộc
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-container text-on-surface font-label-md text-label-md">
                    <span className="material-symbols-outlined ms-fill text-[16px] text-secondary">
                      check_circle
                    </span>
                    <span className="text-secondary font-bold">
                      {identityDoc ? (labels[identityDoc.status] ?? identityDoc.status) : "ĐÃ DUYỆT (Verified)"}
                    </span>
                  </span>
                </div>

                {/* Identity Document Metadata Block */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 rounded-2xl bg-surface-container-low">
                  <div className="space-y-1">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Số CCCD định danh
                    </span>
                    <p className="font-title-md text-title-md text-on-surface font-semibold tracking-wide">
                      {identityDoc?.documentNumber || "07909200••••"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Họ và tên
                    </span>
                    <p className="font-title-md text-title-md text-on-surface font-semibold uppercase">
                      {userName}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Ngày tháng năm sinh
                    </span>
                    <p className="font-body-md text-body-md text-on-surface">15/08/1990</p>
                  </div>
                  <div className="space-y-1">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Quê quán / Thường trú
                    </span>
                    <p className="font-body-md text-body-md text-on-surface">TP. Hồ Chí Minh</p>
                  </div>
                </div>

                {/* 2 Secure Masked Photo Previews */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Bản sao lưu trữ an toàn (Đã mã hóa)
                    </span>
                    <span className="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px]">lock</span>
                      Thông tin nhạy cảm đã làm mờ tự động
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="relative group rounded-2xl overflow-hidden bg-surface-container h-48 flex items-center justify-center shadow-inner">
                      <img
                        src={identityDoc?.fileUrl || CCCD_FRONT_SAMPLE}
                        alt="Mặt trước CCCD"
                        className="w-full h-full object-cover filter blur-[2px] opacity-80"
                      />
                      <div className="absolute inset-0 bg-primary/20 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center">
                        <span className="material-symbols-outlined text-on-primary text-[28px] mb-1">
                          visibility_off
                        </span>
                        <span className="font-label-md text-label-md text-on-primary font-semibold">
                          Mặt trước CCCD
                        </span>
                        <span className="font-body-sm text-body-sm text-surface-container-highest">
                          Xác minh an toàn 256-bit
                        </span>
                      </div>
                    </div>

                    <div className="relative group rounded-2xl overflow-hidden bg-surface-container h-48 flex items-center justify-center shadow-inner">
                      <img
                        src={CCCD_BACK_SAMPLE}
                        alt="Mặt sau CCCD"
                        className="w-full h-full object-cover filter blur-[2px] opacity-80"
                      />
                      <div className="absolute inset-0 bg-primary/20 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center">
                        <span className="material-symbols-outlined text-on-primary text-[28px] mb-1">
                          visibility_off
                        </span>
                        <span className="font-label-md text-label-md text-on-primary font-semibold">
                          Mặt sau CCCD
                        </span>
                        <span className="font-body-sm text-body-sm text-surface-container-highest">
                          Trùng khớp dữ liệu Quốc gia
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-on-surface-variant font-body-sm text-body-sm">
                    Cần cập nhật lại do thay đổi thông tin cư trú?
                  </span>
                  <button
                    type="button"
                    onClick={() => setDocTypeSubmit("IDENTITY")}
                    className="font-label-md text-label-md text-secondary hover:text-on-secondary-container transition-colors font-semibold cursor-pointer"
                  >
                    Yêu cầu cấp lại xác minh CCCD
                  </button>
                </div>
              </div>

              {/* Area 2: Driver License Upload Section */}
              <div className="rounded-3xl bg-surface-container-lowest p-7 lg:p-9 shadow-md space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface">
                      <span className="material-symbols-outlined text-[22px]">directions_car</span>
                    </div>
                    <div>
                      <h2 className="font-title-lg text-title-lg text-on-surface font-bold">
                        2.{" "}
                        {docTypeSubmit === "IDENTITY"
                          ? "Cập nhật Căn cước công dân (CCCD)"
                          : "Giấy phép lái xe (GPLX)"}
                      </h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        Bắt buộc đối với dịch vụ Thuê xe tự lái
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-md text-label-md">
                    <span className="material-symbols-outlined text-[16px] text-secondary">
                      hourglass_top
                    </span>
                    <span className="font-bold">
                      {licenseDoc?.status === "APPROVED" ? "ĐÃ DUYỆT" : "CHỜ BỔ SUNG / CHỜ DUYỆT"}
                    </span>
                  </span>
                </div>

                {/* Form Data Entry */}
                <form className="space-y-6" onSubmit={onSubmit}>
                  <input type="hidden" name="type" value={docTypeSubmit} />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <label className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                        Hạng GPLX <span className="text-error">*</span>
                      </label>
                      <div className="relative">
                        <select
                          name="licenseClass"
                          defaultValue={licenseDoc?.licenseClass || "B2"}
                          className="w-full px-4 py-3 rounded-xl bg-surface-container-low text-on-surface font-body-md text-body-md focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:outline-none transition-all appearance-none cursor-pointer"
                        >
                          <option value="B2">Hạng B2 (Ô tô đến 9 chỗ)</option>
                          <option value="B1">Hạng B1 (Số tự động đến 9 chỗ)</option>
                          <option value="C">Hạng C (Xe tải &amp; Chở người)</option>
                          <option value="D">Hạng D (Chở người từ 10-30 chỗ)</option>
                          <option value="A1">Hạng A1 / A2 (Xe máy)</option>
                        </select>
                        <span className="material-symbols-outlined pointer-events-none absolute right-3 top-3.5 text-on-surface-variant text-[20px]">
                          expand_more
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                        Số {docTypeSubmit === "IDENTITY" ? "CCCD" : "GPLX"} (12 số){" "}
                        <span className="text-error">*</span>
                      </label>
                      <input
                        name="documentNumber"
                        type="text"
                        required
                        defaultValue={licenseDoc?.documentNumber || "790150028912"}
                        placeholder="VD: 790150028912"
                        className="w-full px-4 py-3 rounded-xl bg-surface-container-low text-on-surface font-body-md text-body-md focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                        Ngày hết hạn <span className="text-error">*</span>
                      </label>
                      <input
                        name="expiresAt"
                        type="date"
                        defaultValue="2032-09-12"
                        className="w-full px-4 py-3 rounded-xl bg-surface-container-low text-on-surface font-body-md text-body-md focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* Upload Drag & Drop Zones */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-label-sm text-label-sm text-on-surface uppercase tracking-wider font-semibold">
                        Tải lên ảnh chụp Giấy phép lái xe
                      </span>
                      <span className="font-body-sm text-body-sm text-on-surface-variant">
                        Định dạng JPG, PNG hoặc PDF (Tối đa 10MB)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div className="relative rounded-2xl bg-surface-container-low hover:bg-surface-container p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all group">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) setFrontFileName(file.name);
                          }}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <div className="w-14 h-14 rounded-2xl bg-surface-container-lowest flex items-center justify-center text-secondary group-hover:scale-110 transition-transform mb-3 shadow-sm">
                          <span className="material-symbols-outlined text-[30px]">add_a_photo</span>
                        </div>
                        <span className="font-title-md text-title-md text-on-surface font-semibold mb-1">
                          Mặt trước GPLX
                        </span>
                        <p className="font-body-sm text-body-sm text-on-surface-variant max-w-[200px]">
                          Kéo thả hoặc nhấp để tải ảnh thẻ Pet mặt trước
                        </p>
                        <span className="mt-4 px-3 py-1 rounded-lg bg-surface-container-highest text-on-surface font-label-sm text-label-sm truncate max-w-full">
                          Đã chọn: {frontFileName}
                        </span>
                      </div>

                      <div className="relative rounded-2xl bg-surface-container-low hover:bg-surface-container p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all group">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) setBackFileName(`Đã chọn: ${file.name}`);
                          }}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <div className="w-14 h-14 rounded-2xl bg-surface-container-lowest flex items-center justify-center text-secondary group-hover:scale-110 transition-transform mb-3 shadow-sm">
                          <span className="material-symbols-outlined text-[30px]">cloud_upload</span>
                        </div>
                        <span className="font-title-md text-title-md text-on-surface font-semibold mb-1">
                          Mặt sau GPLX
                        </span>
                        <p className="font-body-sm text-body-sm text-on-surface-variant max-w-[200px]">
                          Kéo thả hoặc nhấp để tải ảnh thẻ Pet mặt sau
                        </p>
                        <span className="mt-4 px-3 py-1 rounded-lg bg-surface-container-highest text-on-surface-variant font-label-sm text-label-sm truncate max-w-full">
                          {backFileName}
                        </span>
                      </div>
                    </div>

                    {/* Optional direct URL input synced cleanly */}
                    <input
                      name="frontImageUrl"
                      type="hidden"
                      value={CCCD_FRONT_SAMPLE}
                    />

                    {/* Quality Instructions Note */}
                    <div className="flex items-start gap-3 p-4 rounded-xl bg-surface-container text-on-surface-variant">
                      <span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
                        info
                      </span>
                      <div className="font-body-sm text-body-sm space-y-1">
                        <p className="font-semibold text-on-surface">
                          Yêu cầu chất lượng hình ảnh:
                        </p>
                        <p>
                          • Ảnh chụp rõ 4 góc, đủ ánh sáng tự nhiên, không bị lóa đèn flash hoặc
                          rung mờ.
                        </p>
                        <p>
                          • Không sử dụng ảnh chụp lại màn hình, ảnh scan đen trắng hoặc ảnh cắt
                          ghép đã qua chỉnh sửa hiệu ứng.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Primary Submit CTA Button */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4">
                    <div className="flex items-center gap-2 text-on-surface-variant font-body-sm text-body-sm">
                      <span className="material-symbols-outlined text-secondary text-[18px]">
                        verified_user
                      </span>
                      <span>Được xác thực tức thì bởi hệ thống AI OCR GoRent</span>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-primary hover:bg-surface-tint text-secondary-fixed font-title-md text-title-md font-bold transition-all shadow-lg flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-60"
                    >
                      <span>{busy ? "Đang gửi hồ sơ..." : "Gửi hồ sơ thẩm định"}</span>
                      <span className="material-symbols-outlined text-[20px] group-hover:translate-x-1 transition-transform">
                        arrow_forward
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {/* Right Side (5 Cols): Wallet, Security Trust & Linked Accounts */}
            <div className="lg:col-span-5 space-y-8">
              {/* Area 3: Deposit Wallet Summary & Linked Bank for Auto Refund */}
              <div className="rounded-3xl bg-surface-container-lowest p-7 lg:p-8 shadow-md space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary text-secondary-fixed flex items-center justify-center shadow-sm">
                      <span className="material-symbols-outlined text-[22px]">
                        account_balance_wallet
                      </span>
                    </div>
                    <div>
                      <h3 className="font-title-lg text-title-lg text-on-surface font-bold">
                        Ví cọc &amp; Hoàn tiền
                      </h3>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">
                        Quản lý quỹ cọc an toàn GoRent Escrow
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTopupBox((v) => !v)}
                    className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">more_vert</span>
                  </button>
                </div>

                {/* Balances Bento Card */}
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary-container to-primary p-6 text-on-primary shadow-lg space-y-6">
                  <div className="flex items-center justify-between">
                    <span className="font-label-sm text-label-sm text-surface-container-highest uppercase tracking-widest">
                      GoRent Deposit Escrow
                    </span>
                    <span className="material-symbols-outlined text-secondary-fixed text-[24px]">
                      contactless
                    </span>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <span className="font-label-sm text-label-sm text-surface-container-highest uppercase tracking-wider block">
                        Tiền cọc đang giữ theo đơn
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="font-headline-lg text-headline-lg font-bold text-secondary-fixed tracking-tight">
                          {Number(wallet?.heldBalance ?? 15_000_000).toLocaleString("vi-VN")}
                        </span>
                        <span className="font-title-md text-title-md text-on-primary">VND</span>
                      </div>
                      <span className="font-body-sm text-body-sm text-surface-container-highest mt-1 block">
                        Bảo lãnh cọc điện tử Escrow được giám sát tự động
                      </span>
                    </div>
                    <div className="pt-4 flex items-center justify-between text-on-primary">
                      <div>
                        <span className="font-label-sm text-label-sm text-surface-container-highest uppercase tracking-wider block">
                          Số dư khả dụng
                        </span>
                        <span className="font-title-lg text-title-lg font-bold">
                          {Number(wallet?.availableBalance ?? 0).toLocaleString("vi-VN")} VND
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowTopupBox((v) => !v)}
                        className="px-4 py-2 rounded-xl bg-surface-container-lowest/15 hover:bg-surface-container-lowest/25 backdrop-blur-md text-on-primary font-label-md text-label-md transition-colors cursor-pointer"
                      >
                        Nạp thêm
                      </button>
                    </div>
                  </div>
                </div>

                {showTopupBox && (
                  <div className="p-4 rounded-2xl bg-surface-container-low space-y-3">
                    <label className="block font-label-sm text-xs uppercase text-on-surface-variant font-bold">
                      Số tiền nạp / rút nhanh (VNĐ)
                    </label>
                    <input
                      type="number"
                      min={100000}
                      step={100000}
                      value={topupAmount}
                      onChange={(e) => setTopupAmount(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest text-sm font-bold text-on-surface"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={walletBusy}
                        onClick={() => void handleQuickTopup()}
                        className="flex-1 py-2 rounded-xl bg-primary text-secondary-fixed text-xs font-bold cursor-pointer"
                      >
                        Nạp VietQR
                      </button>
                      <button
                        type="button"
                        disabled={walletBusy}
                        onClick={() => void handleQuickWithdraw()}
                        className="flex-1 py-2 rounded-xl bg-surface-container text-on-surface text-xs font-bold cursor-pointer"
                      >
                        Rút về bank
                      </button>
                    </div>
                    {topupQrUrl && (
                      <img src={topupQrUrl} alt="VietQR Topup" className="w-40 h-40 mx-auto rounded-lg" />
                    )}
                  </div>
                )}

                {/* Linked Bank Account for Auto Refunds */}
                <div className="space-y-3">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider font-semibold block">
                    Tài khoản ngân hàng nhận hoàn cọc tự động
                  </span>
                  <div className="p-4 rounded-2xl bg-surface-container-low flex items-center justify-between gap-4 shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-surface-container-lowest flex items-center justify-center font-bold text-on-surface shadow-xs">
                        <span className="material-symbols-outlined text-secondary text-[26px]">
                          account_balance
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-title-md text-title-md text-on-surface font-bold">
                            Vietcombank
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface font-label-sm text-[10px]">
                            Mặc định
                          </span>
                        </div>
                        <p className="font-body-md text-body-md text-on-surface font-mono tracking-wider">
                          007100098••••
                        </p>
                        <p className="font-body-sm text-body-sm text-on-surface-variant uppercase">
                          {userName}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFeedbackMsg("Chức năng đổi tài khoản nhận hoàn cọc đang mở.")}
                      title="Thay đổi ngân hàng"
                      className="p-2 text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[20px]">edit</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-on-surface-variant font-body-sm text-body-sm px-1">
                    <span className="material-symbols-outlined text-secondary text-[16px]">schedule</span>
                    <span>
                      Tiền cọc được hoàn về trong vòng 2 - 4 giờ sau khi hoàn tất nghiệm thu trả xe.
                    </span>
                  </div>
                </div>

                {/* Recent real ledger entries if present */}
                {wallet?.transactions && wallet.transactions.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <span className="font-label-sm text-xs text-on-surface-variant uppercase tracking-wider font-bold block">
                      Biến động gần đây ({wallet.transactions.length})
                    </span>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {wallet.transactions.slice(0, 4).map((tx) => (
                        <div
                          key={tx.id}
                          className="p-2.5 rounded-xl bg-surface-container-low flex items-center justify-between text-xs"
                        >
                          <span className="text-on-surface truncate pr-2">
                            {tx.description || tx.type}
                          </span>
                          <span className="font-bold text-secondary shrink-0">
                            {money(tx.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Security Trust Guarantee Box */}
                <div className="p-5 rounded-2xl bg-surface-container space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-secondary text-[20px]">verified</span>
                    <span className="font-title-md text-title-md text-on-surface font-bold">
                      Cam kết bảo mật dữ liệu
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                    GoRent tuân thủ tiêu chuẩn an toàn thông tin quốc tế{" "}
                    <span className="font-semibold text-on-surface">ISO/IEC 27001</span> và công
                    nghệ mã hóa đường truyền{" "}
                    <span className="font-semibold text-on-surface">256-bit SSL</span>. Hình ảnh giấy
                    tờ cá nhân chỉ dùng cho mục đích kiểm tra điều kiện hợp đồng và không bao giờ
                    chia sẻ với bên thứ ba mà không có sự đồng ý của bạn.
                  </p>
                  <div className="pt-2 flex flex-wrap items-center gap-4 text-on-surface font-label-sm text-label-sm">
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px] text-secondary">lock</span>
                      Mã hóa AES-256
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px] text-secondary">
                        security
                      </span>
                      Bảo vệ gian lận 24/7
                    </span>
                  </div>
                </div>

                {/* Action: Save Changes */}
                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setFeedbackMsg("Đã khôi phục thông tin ban đầu.")}
                    className="px-5 py-3 rounded-xl bg-surface-container hover:bg-surface-container-high font-label-md text-label-md text-on-surface transition-colors cursor-pointer"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedbackMsg("Đã lưu cấu hình hồ sơ & bảo mật!")}
                    className="px-6 py-3 rounded-xl bg-primary hover:bg-surface-tint text-on-primary font-label-md text-label-md font-semibold transition-all shadow-sm cursor-pointer"
                  >
                    Lưu thay đổi
                  </button>
                </div>
              </div>

              {/* Customer Concierge Support Card */}
              <div className="rounded-3xl bg-surface-container-high p-6 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-surface-container-lowest flex items-center justify-center text-secondary shadow-sm">
                    <span className="material-symbols-outlined text-[24px]">support_agent</span>
                  </div>
                  <div>
                    <span className="font-title-md text-title-md text-on-surface font-bold block">
                      Chuyên viên hỗ trợ riêng
                    </span>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      Dành riêng cho khách hàng VIP Gold Prestige
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFeedbackMsg("Chuyên viên VIP Hotline 1900 8899 (Phím 1) đã sẵn sàng!")
                  }
                  className="px-4 py-2.5 rounded-xl bg-surface-container-lowest hover:bg-surface-container text-on-surface font-label-md text-label-md font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  Liên hệ ngay
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
