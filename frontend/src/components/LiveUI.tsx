import { RentalLegs } from "./RentalLegs";
import { EvidencePhoto } from "./Evidence";
import { RentalDocuments } from "./RentalDocuments";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Check, FileText, KeyRound, MapPin, Search, ShieldCheck, User, X } from "lucide-react";
import {
  date,
  labels,
  money,
  rentalSourceLabel,
  rentalVehiclePlate,
  rentalVehicleTitle,
  type RentalBooking
} from "../types";
import { StatusBadge, statusTone } from "./StatusBadge";

export function Feedback({ error, loading }: { error?: string; loading?: boolean }) {
  return (
    <>
      {loading && (
        <p className="loading-line" role="status">
          <span className="portal-loading-spinner" aria-hidden="true" />
          <span>Đang tải dữ liệu...</span>
        </p>
      )}
      {error && (
        <p className="error-line" role="alert">
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </p>
      )}
    </>
  );
}

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="live-dialog"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button type="button" className="icon-button" title="Đóng" aria-label="Đóng" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="dialog-content">{children}</div>
    </dialog>
  );
}

export function ConfirmReasonModal({
  error,
  title,
  description,
  label = "Lý do / Ghi chú kiểm toán",
  placeholder = "Nhập lý do chi tiết...",
  confirmLabel = "Xác nhận",
  danger = false,
  minLength = 3,
  busy = false,
  onConfirm,
  close
}: {
  title: string;
  error?: string;
  description?: string;
  label?: string;
  placeholder?: string;
  confirmLabel?: string;
  danger?: boolean;
  minLength?: number;
  busy?: boolean;
  onConfirm: (reason: string) => Promise<void> | void;
  close: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={title} close={close}>
      <form
        className="live-form"
        onSubmit={(e) => {
          e.preventDefault();
          void onConfirm(reason.trim());
        }}
      >
        {description && <p className="muted-copy">{description}</p>}
        <Feedback error={error} />
        <label>
          {label}
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required={minLength > 0}
            minLength={minLength}
            placeholder={placeholder}
            autoFocus
          />
        </label>
        <div className="dual-actions">
          <button
            type="submit"
            className={danger ? "danger-button" : "primary-button"}
            disabled={busy || reason.trim().length < minLength}
          >
            {confirmLabel}
          </button>
          <button type="button" className="secondary-button" onClick={close}>
            Hủy bỏ
          </button>
        </div>
      </form>
    </Modal>
  );
}

const RENTAL_FLOW_STEPS = [
  { key: "PENDING_PAYMENT", label: "Thanh toán" },
  { key: "CONFIRMED", label: "Xác nhận" },
  { key: "READY_FOR_HANDOVER", label: "Bàn giao" },
  { key: "IN_RENTAL", label: "Đang thuê" },
  { key: "RETURN_INSPECTION", label: "Kiểm tra trả" },
  { key: "COMPLETED", label: "Hoàn tất" }
];

function flowStepIndex(status: string): number {
  if (status === "PENDING_PAYMENT") return 0;
  if (status === "PENDING_CONFIRMATION" || status === "CONFIRMED" || status === "DRIVER_ASSIGNED") return 1;
  if (status === "READY_FOR_HANDOVER") return 2;
  if (status === "IN_RENTAL" || status === "OVERDUE") return 3;
  if (status === "RETURN_INSPECTION" || status === "DISPUTED") return 4;
  if (status === "COMPLETED") return 5;
  return -1;
}

export function RentalDetails({ rental }: { rental: RentalBooking }) {
  const currentStep = flowStepIndex(rental.status);
  const cancelled = rental.status.startsWith("CANCELLED") || rental.status === "EXPIRED";

  return (
    <div className="ride-details">
      <RentalDocuments key={rental.id} rentalId={rental.id} />
      <RentalLegs legs={rental.legs} />
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10
        }}
      >
        <div>
          <span className="eyebrow">Hợp đồng thuê xe</span>
          <h3 style={{ fontSize: 18, fontWeight: 800 }}>
            <span className="mono">{rental.bookingCode}</span> · {rentalVehicleTitle(rental)}
          </h3>
        </div>
        <StatusBadge tone={statusTone(rental.status)}>{labels[rental.status] ?? rental.status}</StatusBadge>
      </div>

      {!cancelled && currentStep >= 0 && (
        <div className="rental-stepper" aria-label="Tiến trình đơn thuê">
          {RENTAL_FLOW_STEPS.map((step, idx) => {
            const done = idx < currentStep || (rental.status === "COMPLETED" && idx === 5);
            const current = idx === currentStep && rental.status !== "COMPLETED";
            return (
              <span key={step.key} className={`step-pill ${done ? "done" : current ? "current" : ""}`}>
                {done && <Check size={12} />}
                {step.label}
              </span>
            );
          })}
        </div>
      )}

      {rental.startPin &&
        ["PENDING_CONFIRMATION", "CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(
          rental.status
        ) && (
          <div className="ride-pin">
            <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 650 }}>
              <KeyRound size={17} /> Mã PIN bàn giao xe 4 số
            </span>
            <strong>{rental.startPin}</strong>
          </div>
        )}

      <div className="quote-breakdown">
        <div className="quote-breakdown-row">
          <span>Phương tiện</span>
          <strong>
            {rentalVehicleTitle(rental)} (<span className="mono">{rentalVehiclePlate(rental)}</span>) ·{" "}
            {rentalSourceLabel(rental)}
          </strong>
        </div>
        {rental.rentalMode === "DRIVER_ONLY" && rental.privateDriverPackage && (
          <div className="quote-breakdown-row">
            <span>Gói tài xế riêng</span>
            <strong>
              {labels[rental.privateDriverPackage] ?? rental.privateDriverPackage}
              {rental.customerVehicleInfo?.transmission
                ? ` · ${labels[rental.customerVehicleInfo.transmission] ?? rental.customerVehicleInfo.transmission}`
                : ""}
            </strong>
          </div>
        )}
        <div className="quote-breakdown-row">
          <span>Hình thức & Giao nhận</span>
          <strong>
            {labels[rental.rentalMode] ?? rental.rentalMode} ·{" "}
            {labels[rental.pickupMethod] ?? rental.pickupMethod}
          </strong>
        </div>
        <div className="quote-breakdown-row">
          <span>
            <MapPin size={13} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
            Nhận xe
          </span>
          <strong>
            {date(rental.pickupAt)} · {rental.pickupAddress}
          </strong>
        </div>
        <div className="quote-breakdown-row">
          <span>
            <MapPin size={13} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
            Trả xe
          </span>
          <strong>
            {date(rental.returnAt)} · {rental.returnAddress}
          </strong>
        </div>
        {rental.driver && (
          <div className="quote-breakdown-row">
            <span>
              <User size={13} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
              Tài xế phụ trách
            </span>
            <strong>
              {rental.driver.user.fullName} · Hạng {rental.driver.licenseClass ?? "B2"}
            </strong>
          </div>
        )}
      </div>

      <div className="quote-breakdown">
        <div className="quote-breakdown-row">
          <span>Tiền thuê cơ bản</span>
          <strong>{money(rental.baseRentalFee)}</strong>
        </div>
        {Number(rental.surchargeAmount) > 0 && (
          <div className="quote-breakdown-row">
            <span>Phụ phí lễ / cuối tuần</span>
            <strong>{money(rental.surchargeAmount)}</strong>
          </div>
        )}
        {Number(rental.driverFee) > 0 && (
          <div className="quote-breakdown-row">
            <span>Phí tài xế</span>
            <strong>{money(rental.driverFee)}</strong>
          </div>
        )}
        {Number(rental.deliveryFee) > 0 && (
          <div className="quote-breakdown-row">
            <span>Phí giao xe tận nơi</span>
            <strong>{money(rental.deliveryFee)}</strong>
          </div>
        )}
        {Number(rental.platformServiceFee) > 0 && (
          <div className="quote-breakdown-row">
            <span>Phí dịch vụ nền tảng</span>
            <strong>{money(rental.platformServiceFee)}</strong>
          </div>
        )}
        {Number(rental.tripInsuranceFee) > 0 && (
          <div className="quote-breakdown-row">
            <span>Bảo hiểm chuyến thuê</span>
            <strong>{money(rental.tripInsuranceFee)}</strong>
          </div>
        )}
        {Number(rental.discountAmount) > 0 && (
          <div className="quote-breakdown-row">
            <span>Khuyến mãi</span>
            <strong style={{ color: "var(--brand-strong)" }}>−{money(rental.discountAmount)}</strong>
          </div>
        )}
        <div className="quote-breakdown-row">
          <span>Thuế giá trị gia tăng (VAT) · {Math.round(Number(rental.vatRate) * 100)}%</span>
          <strong>{money(rental.vatAmount)}</strong>
        </div>
        <div
          className="quote-breakdown-row"
          style={{ paddingTop: 6, borderTop: "1px dashed var(--line-strong)" }}
        >
          <span style={{ color: "var(--ink)", fontWeight: 700 }}>Tổng ước tính</span>
          <strong style={{ fontSize: 15, color: "var(--brand-strong)" }}>
            {money(rental.estimatedRentalTotal)}
          </strong>
        </div>
        {Number(rental.securityDepositAmount) > 0 && (
          <div className="quote-breakdown-row">
            <span>
              <ShieldCheck size={13} style={{ verticalAlign: "text-bottom", marginRight: 4 }} />
              Cọc thế chấp ({money(rental.securityDepositAmount)})
            </span>
            <strong>
              Giữ: {money(rental.depositHeldAmount)} · Trừ: {money(rental.depositDeductedAmount)} · Hoàn:{" "}
              {money(rental.depositRefundedAmount)}
            </strong>
          </div>
        )}
        {Number(rental.extraChargesTotal) > 0 && (
          <div className="quote-breakdown-row">
            <span>Phí phát sinh khi trả xe</span>
            <strong>
              {money(rental.extraChargesTotal)} (Thu hộ cầu đường: {money(rental.extraPassthroughTotal)})
            </strong>
          </div>
        )}
        {rental.finalTotal !== null && rental.finalTotal !== undefined && (
          <div className="quote-breakdown-row" style={{ paddingTop: 6, borderTop: "1px solid var(--line)" }}>
            <span style={{ color: "var(--ink)", fontWeight: 750 }}>Tổng quyết toán cuối cùng</span>
            <strong style={{ fontSize: 16, color: "var(--ink)" }}>{money(rental.finalTotal)}</strong>
          </div>
        )}
      </div>

      {rental.extraCharges && rental.extraCharges.length > 0 && (
        <div className="surface-card" style={{ padding: 12, display: "grid", gap: 8 }}>
          <strong style={{ fontSize: 13 }}>Khoản phát sinh ({rental.extraCharges.length})</strong>
          {rental.extraCharges.map((charge) => (
            <div
              key={charge.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                fontSize: 12.5,
                paddingTop: 6,
                borderTop: "1px solid var(--line)"
              }}
            >
              <div>
                <strong>{labels[charge.category] ?? charge.category}</strong>: {charge.description}
                <small style={{ display: "block", color: "var(--muted)" }}>
                  {charge.taxable ? "Chịu thuế giá trị gia tăng (VAT)" : "Thu hộ miễn tính doanh thu sàn"}
                </small>
              </div>
              <div style={{ textAlign: "right" }}>
                <strong className="tabular">{money(charge.amount)}</strong>
                <div>
                  <StatusBadge tone={statusTone(charge.status)}>
                    {labels[charge.status] ?? charge.status}
                  </StatusBadge>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {rental.inspections && rental.inspections.length > 0 && (
        <div className="surface-card" style={{ padding: 12, display: "grid", gap: 6 }}>
          <strong style={{ fontSize: 13 }}>Biên bản giao & nhận xe</strong>
          {rental.inspections.map((ins) => (
            <div key={ins.id} style={{ fontSize: 12.5, color: "var(--ink-secondary)" }}>
              <strong>{ins.type === "CHECK_IN" ? "Bàn giao xe" : "Nhận lại xe"}</strong>: Số công tơ mét{" "}
              <span className="mono">{ins.odometerKm}</span> km · Nhiên liệu/Pin{" "}
              <span className="mono">{ins.fuelLevelPct}%</span>
              {ins.conditionNotes ? ` · ${ins.conditionNotes}` : ""}
              <div className="grid grid-cols-2 gap-2">
                {ins.photos?.map((p, i) => (
                  <EvidencePhoto
                    key={p.id}
                    rentalId={rental.id}
                    photoId={p.id}
                    label={"Ảnh biên bản " + (i + 1)}
                  />
                ))}
              </div>
              {ins.type === "CHECK_IN" && rental.status === "READY_FOR_HANDOVER" && (
                <p>Đang chờ khách xác nhận mã bàn giao.</p>
              )}
            </div>
          ))}
        </div>
      )}

      {rental.invoice && (
        <div className="inline-success" style={{ margin: 0 }}>
          <FileText size={16} />
          <span>
            Hóa đơn thuế giá trị gia tăng (VAT){" "}
            <strong className="mono">{rental.invoice.invoiceNumber}</strong> · Tổng{" "}
            <strong>{money(rental.invoice.total)}</strong>
          </span>
        </div>
      )}

      {rental.statusLogs && rental.statusLogs.length > 0 && (
        <details style={{ fontSize: 12.5, color: "var(--muted)" }}>
          <summary style={{ cursor: "pointer", fontWeight: 650, color: "var(--ink-secondary)" }}>
            Lịch sử trạng thái ({rental.statusLogs.length})
          </summary>
          <div style={{ display: "grid", gap: 4, marginTop: 8 }}>
            {rental.statusLogs.map((log) => (
              <div key={log.id}>
                • {date(log.createdAt)} — <strong>{labels[log.toStatus] ?? log.toStatus}</strong>
                {log.note ? ` (${log.note})` : ""}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/** Shared search input with inline icon and quick-clear button for admin toolbars. */
export function SearchControl({
  value,
  onChange,
  placeholder = "Tìm kiếm...",
  ariaLabel
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}) {
  return (
    <div className="search-control">
      <Search size={16} aria-hidden="true" />
      <input
        type="text"
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button
          type="button"
          className="search-clear-btn"
          aria-label="Xóa từ khóa tìm kiếm"
          title="Xóa"
          onClick={() => onChange("")}
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

function buildPageItems(current: number, totalPages: number): (number | "...")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const items: (number | "...")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) items.push("...");
  for (let p = start; p <= end; p += 1) items.push(p);
  if (end < totalPages - 1) items.push("...");
  items.push(totalPages);
  return items;
}

/** Shared numbered pagination footer for data tables. */
export function Pager({
  page,
  total,
  pageSize = 10,
  itemLabel = "bản ghi",
  change
}: {
  page: number;
  total: number;
  pageSize?: number;
  itemLabel?: string;
  change: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), pages);
  const pageItems = buildPageItems(safePage, pages);
  return (
    <div className="pager" role="navigation" aria-label="Phân trang">
      <span className="pager-summary">
        Trang <strong>{safePage}</strong>/{pages} · <strong>{total}</strong> {itemLabel}
      </span>
      <div className="pager-controls">
        <button type="button" disabled={safePage <= 1} onClick={() => change(safePage - 1)}>
          Trước
        </button>
        {pageItems.map((item, idx) =>
          item === "..." ? (
            <span key={`gap-${idx}`} className="pager-ellipsis" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              aria-current={item === safePage ? "page" : undefined}
              className={item === safePage ? "active" : undefined}
              onClick={() => change(item)}
            >
              {item}
            </button>
          )
        )}
        <button type="button" disabled={safePage >= pages} onClick={() => change(safePage + 1)}>
          Sau
        </button>
      </div>
    </div>
  );
}
