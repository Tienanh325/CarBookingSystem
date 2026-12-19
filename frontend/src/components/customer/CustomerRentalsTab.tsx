import { DisputePanel, hasDispute } from "../DisputePanel";
import { TripRatingPanel } from "./TripRatingPanel";
import { EvidencePhoto } from "../Evidence";
import { CancellationPolicy } from "./CancellationPolicy";
import { mutate } from "../../services/api";
import { RentalOperations } from "../RentalOperations";
import { RentalDocuments } from "../RentalDocuments";
import { useEffect, useState } from "react";

import { useResource } from "../../services/live";
import { resolveVehicleImage } from "../../services/vehicleMedia";
import { date, labels, money, type RentalBooking } from "../../types";

function stepIndexForStatus(status: string) {
  switch (status) {
    case "PENDING_PAYMENT":
    case "PENDING_CONFIRMATION":
      return 0;
    case "CONFIRMED":
    case "DRIVER_ASSIGNED":
    case "READY_FOR_HANDOVER":
      return 1;
    case "IN_RENTAL":
    case "OVERDUE":
    case "RETURN_INSPECTION":
    case "DISPUTED":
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
  onRefresh,
  busy
}: {
  rentals: RentalBooking[];
  activeDetail: RentalBooking | null | undefined;
  selectedId: string;
  onSelect: (id: string) => void;
  onRefresh: () => Promise<void>;
  onAction: (path: string, payload: unknown, okMessage: string) => Promise<void>;
  busy: boolean;
}) {
  const [now, setNow] = useState(Date.now);
  const [review, setReview] = useState<{ status: string; tab: "CHECK_IN" | "CHECK_OUT" }>();
  const [excluded, exclude] = useState<string[]>([]);
  const [dispute, setDispute] = useState("");
  const [acceptedReturn, setAcceptedReturn] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [extendDays, setExtendDays] = useState<1 | 2 | 3>(1);
  const [showExtendModal, setShowExtendModal] = useState(false);
  const extensionBooking =
    activeDetail ?? (selectedId ? rentals.find((r) => r.id === selectedId) : rentals[0]);
  const extensionReturnAt = extensionBooking
    ? new Date(new Date(extensionBooking.returnAt).getTime() + extendDays * 86_400_000).toISOString()
    : "";
  const extensionQuote = useResource<{
    rentalId: string;
    newReturnAt: string;
    totalAmount: number;
    vatAmount: number;
  }>(
    showExtendModal && extensionBooking
      ? `/rentals/${extensionBooking.id}/extension-quote?newReturnAt=${encodeURIComponent(extensionReturnAt)}`
      : null
  );
  const extensionQuoteReady =
    !extensionQuote.loading &&
    !extensionQuote.error &&
    extensionQuote.data?.rentalId === extensionBooking?.id &&
    extensionQuote.data?.newReturnAt === extensionReturnAt;
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [toast, setToast] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [sosModal, setSosModal] = useState(false);
  const [sosNote, setSosNote] = useState("");

  useEffect(() => {
    if (extensionBooking?.status !== "PENDING_PAYMENT") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [extensionBooking?.status]);

  function pushToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2600);
  }

  async function copyValue(val: string, msg: string) {
    try {
      await navigator.clipboard.writeText(val);
      pushToast(msg);
    } catch {
      pushToast("Không thể sao chép tự động. Vui lòng sao chép thủ công.");
    }
  }

  if (rentals.length === 0 && !selectedId && !activeDetail) {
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

  const booking = extensionBooking;
  if (!booking)
    return (
      <p className="p-6 text-center" role="status">
        Đang tải chi tiết đơn đã chọn…
      </p>
    );
  const currentStep = stepIndexForStatus(booking.status);
  const handoverTab =
    review?.status === booking.status
      ? review.tab
      : booking.inspections?.some((i) => i.type === "CHECK_OUT")
        ? "CHECK_OUT"
        : "CHECK_IN";
  const setHandoverTab = (tab: "CHECK_IN" | "CHECK_OUT") => setReview({ status: booking.status, tab });
  const inspection = booking.inspections?.find((ins) => ins.type === handoverTab);
  const canReceive =
    handoverTab === "CHECK_IN" &&
    booking.status === "READY_FOR_HANDOVER" &&
    inspection &&
    !inspection.customerConfirmedAt;
  const canReturn =
    handoverTab === "CHECK_OUT" &&
    booking.status === "RETURN_INSPECTION" &&
    inspection &&
    !inspection.customerConfirmedAt;
  const charges = (booking.extraCharges ?? []).filter((c) =>
    ["PROPOSED", "CONFIRMED", "RESOLVED", "DISPUTED"].includes(c.status)
  );
  const proposed = charges.filter((c) => c.status === "PROPOSED");
  const disputedIds = proposed.filter((c) => !excluded.includes(c.id)).map((c) => c.id);
  const latestExtension = booking.extensions?.[0];
  const pendingExtension = booking.extensions?.some((e) => e.status === "PENDING");
  const pendingPayment = booking.payments?.find(
    (p) => p.status === "PENDING" && p.purpose === "RENTAL_INITIAL"
  );
  const vietQr = pendingPayment?.vietQr;
  const expiry = pendingPayment?.expiresAt ?? vietQr?.expiresAt ?? booking.paymentExpiresAt;
  const seconds = expiry ? Math.max(0, Math.ceil((Date.parse(expiry) - now) / 1000)) : null;
  const countdownText = seconds
    ? Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
    : "Hết hạn";
  const cancellable = [
    "PENDING_PAYMENT",
    "PENDING_CONFIRMATION",
    "CONFIRMED",
    "DRIVER_ASSIGNED",
    "READY_FOR_HANDOVER"
  ].includes(booking.status);
  const extendable = ["IN_RENTAL", "OVERDUE"].includes(booking.status);

  const baseFee = Number(booking.baseRentalFee || 0);
  const insuranceFee = Number(booking.tripInsuranceFee || 0);
  const serviceFee = Number(booking.platformServiceFee || 0) + Number(booking.deliveryFee || 0);
  const depositAmount = Number(booking.securityDepositAmount ?? 0);
  const rentalSubtotal = Number(booking.estimatedRentalTotal || baseFee + insuranceFee + serviceFee);
  const totalTransfer = rentalSubtotal + depositAmount;

  const vehicleName = booking.vehicle
    ? `${booking.vehicle.brand} ${booking.vehicle.model} ${booking.vehicle.year}`
    : booking.customerVehicleInfo
      ? `${booking.customerVehicleInfo.modelName} (Xe của bạn)`
      : "Dịch vụ Tài xế riêng Prestige";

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
            {booking.status === "PENDING_PAYMENT" && expiry && (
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
            )}
          </div>

          {booking.status === "COMPLETED" && (
            <TripRatingPanel key={booking.id} booking={booking} onRefresh={onRefresh} />
          )}
          {/* 4-Step Interactive Visual Stepper */}
          {!booking.status.startsWith("CANCELLED") && booking.status !== "EXPIRED" && (
            <div className="hidden md:grid md:grid-cols-4 gap-3 pt-2">
              {[
                { idx: 0, sub: "Giai đoạn 1", title: "Đặt xe" },
                { idx: 1, sub: "Giai đoạn 2", title: "Chuẩn bị nhận xe" },
                { idx: 2, sub: "Giai đoạn 3", title: "Thuê và trả xe" },
                { idx: 3, sub: "Giai đoạn 4", title: "Hoàn tất" }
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
                        {isActive ? (labels[booking.status] ?? st.title) : st.title}
                      </span>
                    </div>
                    {isActive && st.idx < 3 && (
                      <div className="absolute -right-2 hidden md:block w-4 h-4 bg-primary rotate-45 z-10" />
                    )}
                  </div>
                );
              })}
            </div>
          )}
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
                    src={resolveVehicleImage(booking.vehicle)}
                    alt={vehicleName}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2.5 py-1 rounded-full bg-primary/90 text-on-primary font-label-sm text-label-sm backdrop-blur-md">
                    {booking.vehicle?.vehicleType?.name || (booking.vehicle ? "Xe thuê" : "Xe của bạn")}
                  </span>
                </div>

                <div className="flex-1 space-y-3 min-w-0 w-full">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-headline-sm text-headline-sm text-on-surface font-bold tracking-tight">
                        {vehicleName}
                      </h2>
                      <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                        {booking.vehicle?.color && `${booking.vehicle.color} • `}
                        {booking.vehicle?.transmission &&
                          (booking.vehicle.transmission === "MANUAL" ? "Số sàn • " : "Số tự động • ")}
                        {booking.rentalMode === "WITH_DRIVER"
                          ? "Kèm tài xế"
                          : booking.rentalMode === "DRIVER_ONLY"
                            ? "Tài xế riêng"
                            : "Tự lái"}
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-lg bg-surface-container font-label-md text-label-md font-bold tracking-wide text-on-surface shrink-0">
                      {booking.vehicle?.plateNumber ||
                        booking.customerVehicleInfo?.licensePlate ||
                        "Chưa có biển số"}
                    </span>
                  </div>

                  {/* Security PIN Handover Notice */}
                  {booking.startPin && cancellable && (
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
                            Chỉ xác nhận mã sau khi kiểm tra xe và biên bản
                          </div>
                        </div>
                      </div>
                      <div className="bg-primary text-secondary-fixed font-headline-sm text-headline-sm px-4 py-1.5 rounded-xl tracking-widest font-bold shadow-inner">
                        {booking.startPin}
                      </div>
                    </div>
                  )}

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
            {booking.driver && (
              <section className="rounded-2xl bg-white p-5 shadow-sm flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold">Tài xế phụ trách</h3>
                  {booking.driver.user.fullName}
                  <p className="text-sm">{booking.driver.user.phone}</p>
                </div>
                {booking.driver.user.phone && (
                  <a className="primary-button" href={"tel:" + booking.driver.user.phone}>
                    Gọi tài xế
                  </a>
                )}
              </section>
            )}

            {hasDispute(booking) && <DisputePanel key={"case-" + booking.id} rental={booking} />}
            <RentalOperations key={`operations-${booking.id}`} rentalId={booking.id} />
            <RentalDocuments key={booking.id} rentalId={booking.id} />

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
                    Biên bản nhận xe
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
                    Biên bản trả xe
                  </button>
                </div>
              </div>

              {!inspection ? (
                <p className="text-sm">Chưa có biên bản {handoverTab === "CHECK_IN" ? "giao" : "trả"} xe.</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {inspection.photos?.map((pic, i) => (
                      <EvidencePhoto
                        key={pic.id}
                        rentalId={booking.id}
                        photoId={pic.id}
                        label={"Ảnh biên bản " + (i + 1)}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-surface-container-low rounded-xl">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-primary">
                        <span className="material-symbols-outlined text-[20px]">speed</span>
                      </div>
                      <div>
                        <span className="block font-label-sm text-label-sm text-on-surface-variant">
                          Số công tơ mét
                        </span>
                        <span className="font-title-md text-title-md text-on-surface font-bold">
                          {inspection.odometerKm.toLocaleString("vi-VN")} km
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
                          {inspection.fuelLevelPct}% dung tích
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
                          {inspection?.conditionNotes || "Chưa ghi chú"}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {handoverTab === "CHECK_OUT" && inspection && (
                <section className="space-y-2 text-sm">
                  <h4 className="font-bold">Phụ phí khi trả xe</h4>
                  {charges.map((c) => (
                    <div key={c.id} className="flex justify-between gap-3">
                      <span>{c.description || labels[c.category] || "Phụ phí"}</span>
                      <strong>{money(c.amount)}</strong>
                    </div>
                  ))}
                  <p>Tổng phụ phí {money(charges.reduce((sum, c) => sum + Number(c.amount), 0))}</p>
                </section>
              )}
              {inspection?.customerConfirmedAt && (
                <p>Đã xác nhận lúc {date(inspection.customerConfirmedAt)}</p>
              )}
              {canReceive &&
                (inspection.photos?.some((p) => p.objectKey) ? (
                  <form
                    key={booking.id}
                    className="live-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const pin = String(new FormData(e.currentTarget).get("pin"));
                      void onAction(
                        `/rentals/${booking.id}/confirm-checkin`,
                        { pin },
                        "Đã nhận xe và bắt đầu chuyến đi."
                      );
                    }}
                  >
                    <label>
                      Mã bàn giao 4 số
                      <input
                        name="pin"
                        inputMode="numeric"
                        required
                        pattern="[0-9]{4}"
                        maxLength={4}
                        autoComplete="off"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-primary text-white p-3"
                    >
                      Xác nhận đã nhận xe
                    </button>
                  </form>
                ) : (
                  <p>Biên bản chưa có ảnh hợp lệ. Vui lòng yêu cầu bên giao xe bổ sung ảnh.</p>
                ))}
              {canReturn && (
                <section className="space-y-3">
                  <label className="flex gap-2 items-start text-sm">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={acceptedReturn}
                      onChange={(e) => setAcceptedReturn(e.target.checked)}
                    />
                    Tôi đồng ý với biên bản trả xe và các khoản phí trên.
                  </label>
                  <button
                    type="button"
                    disabled={busy || !acceptedReturn || !!dispute.trim()}
                    className="w-full rounded-xl bg-primary text-white p-3 disabled:opacity-50"
                    onClick={() =>
                      void onAction(
                        `/rentals/${booking.id}/confirm-return`,
                        {},
                        "Đã xác nhận trả xe và quyết toán."
                      )
                    }
                  >
                    Xác nhận trả xe và quyết toán
                  </button>
                  {proposed.length > 0 && (
                    <fieldset className="space-y-2">
                      <legend className="font-medium">Chọn khoản cần khiếu nại</legend>
                      {proposed.map((c) => (
                        <label className="block" key={c.id}>
                          <input
                            type="checkbox"
                            disabled={busy}
                            checked={!excluded.includes(c.id)}
                            onChange={(e) => {
                              exclude(
                                e.target.checked ? excluded.filter((id) => id !== c.id) : [...excluded, c.id]
                              );
                              setAcceptedReturn(false);
                            }}
                          />{" "}
                          {c.description} · {money(c.amount)}
                        </label>
                      ))}
                      <p className="text-sm">
                        Khi gửi khiếu nại, khoản bỏ chọn sẽ được tính đủ. Bạn có thể bổ sung ảnh và tài liệu
                        sau khi gửi.
                      </p>
                    </fieldset>
                  )}
                  <label className="block text-sm">
                    Nếu chưa đồng ý, hãy ghi lý do cần kiểm tra lại (ít nhất 5 ký tự).
                    <textarea
                      className="mt-2 w-full rounded-xl bg-slate-100 p-3"
                      aria-label="Lý do khiếu nại"
                      value={dispute}
                      disabled={busy}
                      maxLength={500}
                      onChange={(e) => {
                        setDispute(e.target.value);
                        setAcceptedReturn(false);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={
                      busy || dispute.trim().length < 5 || (proposed.length > 0 && !disputedIds.length)
                    }
                    className="rounded-xl border border-slate-300 p-3 disabled:opacity-50"
                    onClick={() =>
                      void onAction(
                        `/rentals/${booking.id}/dispute`,
                        {
                          reason: dispute.trim(),
                          ...(disputedIds.length < proposed.length ? { chargeIds: disputedIds } : {})
                        },
                        "Đã gửi khiếu nại. Đơn đang chờ xử lý."
                      )
                    }
                  >
                    Gửi khiếu nại
                  </button>
                </section>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (40% ~ 5 cols) - VietQR Payment & Fast Actions */}
          <div className="lg:col-span-5 space-y-6 order-first lg:order-last">
            {/* Payment Gateway Box */}
            {booking.status === "PENDING_PAYMENT" && (
              <div className="bg-surface-container-lowest rounded-xl p-6 shadow-xl relative overflow-hidden">
                <h3 className="font-bold mb-3">Thanh toán đơn thuê</h3>
                <div className="space-y-3">
                  {seconds !== 0 && vietQr && (
                    <div className="space-y-2 bg-slate-50 p-4 rounded-xl">
                      {vietQr.qrUrl && (
                        <img src={vietQr.qrUrl} alt="Mã thanh toán" className="max-w-48 mx-auto" />
                      )}
                      <p>{vietQr.accountName}</p>
                      <button
                        onClick={() => void copyValue(vietQr.accountNumber, "Đã sao chép số tài khoản")}
                      >
                        Số tài khoản: {vietQr.accountNumber} · Sao chép
                      </button>
                      <button onClick={() => void copyValue(vietQr.reference, "Đã sao chép nội dung")}>
                        Nội dung: {vietQr.reference} · Sao chép
                      </button>
                    </div>
                  )}
                  {seconds === 0 ? (
                    <p>Đã hết thời gian giữ chỗ. Vui lòng không chuyển tiền.</p>
                  ) : (
                    <>
                      {pendingPayment && (
                        <strong className="block">Cần thanh toán: {money(pendingPayment.amount)}</strong>
                      )}
                      {!vietQr && (
                        <p>Chưa có thông tin chuyển khoản. Vui lòng kiểm tra lại trạng thái đơn.</p>
                      )}
                      <p>Nếu đã chuyển khoản, hãy kiểm tra trạng thái và không chuyển lại.</p>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={refreshing || busy}
                    className="w-full rounded-xl bg-primary text-white p-3"
                    onClick={async () => {
                      setRefreshing(true);
                      try {
                        await onRefresh();
                      } finally {
                        setRefreshing(false);
                      }
                    }}
                  >
                    {refreshing ? "Đang kiểm tra…" : "Kiểm tra trạng thái thanh toán"}
                  </button>
                </div>
              </div>
            )}

            {/* Fast Action Buttons Strip */}
            <div className="mt-6 space-y-3">
              {latestExtension && (
                <p className="rounded-xl bg-slate-100 p-4 text-sm">
                  Gia hạn đến {date(latestExtension.newReturnAt)} · {money(latestExtension.totalAmount)} ·{" "}
                  {latestExtension.status === "PENDING"
                    ? "Chờ chủ xe duyệt"
                    : latestExtension.status === "APPROVED"
                      ? "Đã duyệt"
                      : "Đã từ chối"}
                </p>
              )}
              {extendable && !pendingExtension && (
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
              )}
              {cancellable && (
                <button
                  type="button"
                  onClick={() => setShowCancelModal(true)}
                  className="w-full py-3 px-4 rounded-xl bg-surface-container-lowest hover:bg-surface-container text-on-surface-variant hover:text-on-surface font-label-md text-label-md font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">cancel</span>
                  Hủy đơn thuê (Chính sách hoàn cọc)
                </button>
              )}
              {(extendable || cancellable) && (
                <button
                  type="button"
                  onClick={() => {
                    setSendError("");
                    setSosModal(true);
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-error text-on-error hover:bg-error/90 font-label-md text-label-md font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-error/20 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">fmd_bad</span>
                  Cảnh báo khẩn cấp (SOS)
                </button>
              )}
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
                  <span>Phí bảo hiểm:</span>
                  <span className="font-medium text-on-surface">{money(insuranceFee)}</span>
                </div>
                <div className="flex justify-between text-on-surface-variant">
                  <span>Phí dịch vụ nền tảng &amp; giao xe tận nơi:</span>
                  <span className="font-medium text-on-surface">{money(serviceFee)}</span>
                </div>
                <div className="flex justify-between text-on-surface-variant">
                  <span>Tiền cọc tài sản:</span>
                  <span className="font-medium text-on-surface">{money(depositAmount)}</span>
                </div>
                <div className="pt-2 flex justify-between font-title-md text-title-md text-on-surface font-bold">
                  <span>
                    {booking.finalTotal != null ? "Tổng tiền sau quyết toán" : "Giá thuê dự kiến và tiền cọc"}
                  </span>
                  <span className="text-secondary font-bold">
                    {money(booking.finalTotal ?? totalTransfer)}
                  </span>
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
              Chọn số ngày muốn kéo dài. Giá giữ theo đơn ban đầu; lịch xe và hồ sơ sẽ được kiểm tra khi gửi
              và duyệt yêu cầu.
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
                </button>
              ))}
            </div>
            <p className="text-sm" role="status">
              {extensionQuote.error ||
                (extensionQuoteReady
                  ? `Phí gia hạn: ${money(extensionQuote.data!.totalAmount)} (đã gồm thuế ${money(extensionQuote.data!.vatAmount)}).`
                  : "Đang tính phí gia hạn...")}
            </p>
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
                disabled={busy || !extendable || pendingExtension || !extensionQuoteReady}
                onClick={() => {
                  const newReturnAt = new Date(
                    new Date(booking.returnAt).getTime() + extendDays * 86_400_000
                  ).toISOString();
                  void onAction(
                    `/rentals/${booking.id}/extensions`,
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
      {showCancelModal && cancellable && (
        <div className="fixed inset-0 z-50 bg-primary/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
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
              {booking.cancellationFeePreview == null ? (
                "Chưa xác định được phí hủy. Hãy tải lại đơn trước khi xác nhận."
              ) : (
                <>
                  Phí hủy hiện tại <strong>{money(booking.cancellationFeePreview)}</strong>
                </>
              )}
            </p>
            <CancellationPolicy />
            <div className="flex gap-3">
              <button
                type="button"
                className="flex-1 p-3 rounded-xl bg-slate-100"
                onClick={() => setShowCancelModal(false)}
              >
                Giữ lại đơn thuê
              </button>
              <button
                type="button"
                disabled={busy || booking.cancellationFeePreview == null}
                className="flex-1 p-3 rounded-xl bg-error text-white disabled:opacity-50"
                onClick={() => {
                  void onAction(
                    `/rentals/${booking.id}/cancel`,
                    { reason: "Khách hàng yêu cầu hủy đơn", expectedFee: booking.cancellationFeePreview },
                    "Đã hủy đơn thuê."
                  );
                  setShowCancelModal(false);
                }}
              >
                Xác nhận hủy đơn
              </button>
            </div>
          </div>
        </div>
      )}
      {sosModal && (
        <div className="fixed inset-0 z-50 bg-primary/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-title-lg text-error font-bold">Cảnh báo khẩn cấp (SOS)</h3>
            <p className="text-sm">
              Gửi yêu cầu hỗ trợ cho đội vận hành kèm mã đơn {booking.bookingCode}. Vui lòng ghi rõ vị trí và
              tình trạng của bạn.
            </p>
            <textarea
              rows={3}
              placeholder="Vị trí và nội dung cần hỗ trợ"
              maxLength={500}
              value={sosNote}
              onChange={(e) => setSosNote(e.target.value)}
              className="w-full p-3 rounded-xl bg-surface-container-low text-sm text-on-surface"
            />
            {sendError && (
              <p className="error-line" role="alert">
                {sendError}
              </p>
            )}
            <div className="flex gap-3">
              <button
                type="button"
                disabled={sending}
                onClick={() => setSosModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-surface-container font-bold text-sm cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={sending || !sosNote.trim()}
                onClick={async () => {
                  setSending(true);
                  setSendError("");
                  try {
                    await mutate("/safety/sos", { rentalId: booking.id, message: sosNote.trim() });
                    setSosModal(false);
                    setSosNote("");
                    pushToast("Đã gửi cảnh báo khẩn cấp (SOS) đến đội vận hành.");
                  } catch (e) {
                    setSendError((e as Error).message);
                  } finally {
                    setSending(false);
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-error text-on-error font-bold text-sm cursor-pointer"
              >
                {sending ? "Đang gửi…" : "Gửi cảnh báo khẩn cấp (SOS)"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 xl:bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-primary text-on-primary font-label-md text-label-md shadow-xl flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-secondary">check_circle</span>
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
