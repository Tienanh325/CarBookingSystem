import { useState, type FormEvent } from "react";
import { BadgeCheck, Check, FileText, KeyRound, Plus, QrCode, ShieldCheck, Star, Wallet } from "lucide-react";
import { apiRequest } from "../services/api";
import {
  date,
  labels,
  money,
  terminal,
  type CustomerDocument,
  type CustomerWallet,
  type RentalBooking,
  type RentalInvoice
} from "../types";
import { Modal, RentalDetails } from "./LiveUI";
import { MapCanvas } from "./MapCanvas";
import { StatusBadge, statusTone } from "./StatusBadge";

export function CustomerRentalsTab({
  rentals,
  displayedRental,
  onSelectRental,
  onAction,
  busy,
  toIsoWithOffset
}: {
  rentals: RentalBooking[];
  displayedRental: RentalBooking | null;
  onSelectRental: (r: RentalBooking) => void;
  onAction: (path: string, body?: unknown, msg?: string) => Promise<void>;
  busy: boolean;
  toIsoWithOffset: (val: string) => string;
}) {
  const [filter, setFilter] = useState<"ALL" | "ACTIVE" | "COMPLETED" | "CANCELLED">("ALL");
  const [pinInput, setPinInput] = useState("");
  const [extendAt, setExtendAt] = useState("");
  const [disputeReason, setDisputeReason] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [rateScore, setRateScore] = useState(5);
  const [rateComment, setRateComment] = useState("");
  const [invoiceModal, setInvoiceModal] = useState<RentalInvoice | null>(null);
  const [invoiceError, setInvoiceError] = useState("");

  const filteredRentals = rentals.filter((r) => {
    if (filter === "ACTIVE") return !terminal(r.status);
    if (filter === "COMPLETED") return r.status === "COMPLETED";
    if (filter === "CANCELLED") return r.status.startsWith("CANCELLED") || r.status === "EXPIRED";
    return true;
  });

  const activeDetail =
    displayedRental && filteredRentals.some((r) => r.id === displayedRental.id)
      ? displayedRental
      : (filteredRentals[0] ?? displayedRental);

  const driverCoords = activeDetail?.driver?.location
    ? { lat: Number(activeDetail.driver.location.lat), lng: Number(activeDetail.driver.location.lng) }
    : null;

  async function openInvoice(rentalId: string) {
    setInvoiceError("");
    try {
      setInvoiceModal(await apiRequest<RentalInvoice>(`/rentals/${rentalId}/invoice`));
    } catch (err) {
      setInvoiceError((err as Error).message);
    }
  }

  return (
    <div className="workspace-split">
      <div className="surface-card" style={{ display: "grid", gap: 12 }}>
        <div className="filter-pills">
          {(
            [
              ["ALL", "Tất cả"],
              ["ACTIVE", "Đang xử lý"],
              ["COMPLETED", "Hoàn thành"],
              ["CANCELLED", "Đã hủy"]
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`filter-chip ${filter === key ? "active" : ""}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="history-list">
          {filteredRentals.map((r) => (
            <button
              type="button"
              key={r.id}
              className={`history-row ${activeDetail?.id === r.id ? "active" : ""}`}
              onClick={() => onSelectRental(r)}
            >
              <div className="history-row-top">
                <strong className="mono">{r.bookingCode}</strong>
                <StatusBadge tone={statusTone(r.status)}>{labels[r.status] ?? r.status}</StatusBadge>
              </div>
              <span>
                {r.vehicle.brand} {r.vehicle.model} ({r.vehicle.plateNumber}) · {labels[r.rentalMode]}
              </span>
              <div className="history-row-top">
                <small>
                  {date(r.pickupAt)} → {date(r.returnAt)}
                </small>
                <strong className="tabular">{money(r.finalTotal ?? r.estimatedRentalTotal)}</strong>
              </div>
            </button>
          ))}
          {!filteredRentals.length && <p className="empty-copy">Không có đơn thuê nào trong mục này.</p>}
        </div>
      </div>

      <div className="surface-card" style={{ display: "grid", gap: 16 }}>
        {activeDetail ? (
          <>
            {(activeDetail.rentalMode === "WITH_DRIVER" || activeDetail.pickupMethod === "DELIVERY") && (
              <div
                style={{ height: 220, borderRadius: 12, overflow: "hidden", border: "1px solid var(--line)" }}
              >
                <MapCanvas
                  pickup={{
                    address: activeDetail.pickupAddress,
                    lat: Number(activeDetail.pickupLat),
                    lng: Number(activeDetail.pickupLng)
                  }}
                  delivery={
                    activeDetail.pickupMethod === "DELIVERY"
                      ? {
                          address: activeDetail.returnAddress,
                          lat: Number(activeDetail.returnLat),
                          lng: Number(activeDetail.returnLng)
                        }
                      : null
                  }
                  driver={driverCoords}
                />
              </div>
            )}

            <RentalDetails rental={activeDetail} />

            {activeDetail.payments?.some((p) => p.vietQr && p.status === "PENDING") && (
              <div style={{ display: "grid", gap: 10 }}>
                {activeDetail.payments
                  .filter((p) => p.vietQr && p.status === "PENDING")
                  .map((p) => (
                    <div key={p.id} className="qr-payment-card">
                      <img src={p.vietQr!.qrUrl} alt={`VietQR ${p.vietQr!.reference}`} />
                      <div style={{ display: "grid", gap: 5 }}>
                        <span className="eyebrow">Thanh toán VietQR</span>
                        <strong className="tabular" style={{ fontSize: 20 }}>
                          {money(p.vietQr!.amount)}
                        </strong>
                        <span style={{ fontSize: 13 }}>
                          Nội dung CK: <code className="mono">{p.vietQr!.reference}</code>
                        </span>
                        <small className="muted-copy">
                          {p.vietQr!.accountName} · STK {p.vietQr!.accountNumber}
                        </small>
                        <small className="muted-copy">Hết hạn: {date(p.vietQr!.expiresAt)}</small>
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {activeDetail.status === "READY_FOR_HANDOVER" && (
              <div className="live-form surface-card" style={{ background: "var(--surface-subtle)" }}>
                <label>
                  Nhập mã PIN 4 số để xác nhận đã nhận xe
                  <input
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder={activeDetail.startPin ?? "4 chữ số"}
                    maxLength={4}
                  />
                </label>
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() =>
                    void onAction(
                      `/rentals/${activeDetail.id}/confirm-checkin`,
                      pinInput ? { pin: pinInput } : {},
                      "Xác nhận nhận xe & bắt đầu chuyến thuê!"
                    ).then(() => setPinInput(""))
                  }
                >
                  <KeyRound size={16} /> Xác nhận nhận xe
                </button>
              </div>
            )}

            {["IN_RENTAL", "OVERDUE"].includes(activeDetail.status) && (
              <div className="live-form surface-card" style={{ background: "var(--surface-subtle)" }}>
                <label>
                  Gia hạn thời gian trả xe mới
                  <input
                    type="datetime-local"
                    value={extendAt}
                    onChange={(e) => setExtendAt(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy || !extendAt}
                  onClick={() =>
                    void onAction(
                      `/rentals/${activeDetail.id}/extensions`,
                      { newReturnAt: toIsoWithOffset(extendAt) },
                      "Đã gửi yêu cầu gia hạn thuê xe."
                    )
                  }
                >
                  <Plus size={16} /> Gửi yêu cầu gia hạn
                </button>
              </div>
            )}

            {activeDetail.status === "RETURN_INSPECTION" && (
              <div className="live-form surface-card" style={{ background: "var(--surface-subtle)" }}>
                <p className="inline-success" style={{ margin: 0 }}>
                  Đã kiểm tra trả xe. Rà soát chi phí phát sinh và xác nhận quyết toán để hoàn cọc!
                </p>
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() =>
                    void onAction(
                      `/rentals/${activeDetail.id}/confirm-return`,
                      {},
                      "Quyết toán & hoàn cọc thành công!"
                    )
                  }
                >
                  <Check size={16} /> Xác nhận trả xe & Hoàn cọc
                </button>
                <label>
                  Nếu không đồng ý phí phát sinh, nhập lý do khiếu nại:
                  <input
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Lý do khiếu nại chi phí phát sinh..."
                  />
                </label>
                <button
                  type="button"
                  className="secondary-button danger-text"
                  disabled={busy || disputeReason.trim().length < 5}
                  onClick={() =>
                    void onAction(
                      `/rentals/${activeDetail.id}/dispute`,
                      { reason: disputeReason },
                      "Đã chuyển đơn sang trạng thái Tranh chấp để Admin xử lý."
                    ).then(() => setDisputeReason(""))
                  }
                >
                  Khiếu nại khoản phát sinh
                </button>
              </div>
            )}

            {[
              "PENDING_PAYMENT",
              "PENDING_CONFIRMATION",
              "CONFIRMED",
              "DRIVER_ASSIGNED",
              "READY_FOR_HANDOVER"
            ].includes(activeDetail.status) && (
              <div className="live-form surface-card" style={{ background: "var(--surface-subtle)" }}>
                <label>
                  Lý do hủy đơn
                  <input
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Nhập lý do hủy đơn (tối thiểu 3 ký tự)..."
                  />
                </label>
                <button
                  type="button"
                  className="secondary-button danger-text"
                  disabled={busy || cancelReason.trim().length < 3}
                  onClick={() =>
                    void onAction(
                      `/rentals/${activeDetail.id}/cancel`,
                      { reason: cancelReason },
                      "Đã hủy đơn thuê và giải phóng tiền cọc."
                    ).then(() => setCancelReason(""))
                  }
                >
                  Hủy đơn thuê
                </button>
              </div>
            )}

            {activeDetail.status === "COMPLETED" && (
              <div className="dual-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => void openInvoice(activeDetail.id)}
                >
                  <FileText size={16} /> Xem hóa đơn VAT
                </button>
              </div>
            )}
            {invoiceError && <p className="error-line">{invoiceError}</p>}

            {activeDetail.status === "COMPLETED" && !activeDetail.rating && (
              <div className="live-form surface-card" style={{ background: "var(--surface-subtle)" }}>
                <strong style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14 }}>
                  <Star size={16} color="var(--amber)" /> Đánh giá xe & dịch vụ
                </strong>
                <div className="coordinate-fields">
                  <label>
                    Số sao (1-5)
                    <select value={rateScore} onChange={(e) => setRateScore(Number(e.target.value))}>
                      {[5, 4, 3, 2, 1].map((s) => (
                        <option key={s} value={s}>
                          {s} sao
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Nhận xét
                    <input
                      value={rateComment}
                      onChange={(e) => setRateComment(e.target.value)}
                      placeholder="Chất lượng xe, giao nhận..."
                    />
                  </label>
                </div>
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() =>
                    void onAction(
                      `/rentals/${activeDetail.id}/rating`,
                      {
                        vehicleScore: rateScore,
                        serviceScore: rateScore,
                        comment: rateComment || undefined
                      },
                      "Cảm ơn bạn đã đánh giá!"
                    ).then(() => setRateComment(""))
                  }
                >
                  Gửi đánh giá
                </button>
              </div>
            )}
          </>
        ) : (
          <p className="empty-copy">Chọn một đơn thuê bên trái để xem chi tiết, mã PIN và thao tác.</p>
        )}
      </div>

      {invoiceModal && (
        <Modal title={`Hóa đơn VAT ${invoiceModal.invoiceNumber}`} close={() => setInvoiceModal(null)}>
          <div className="quote-breakdown">
            <div className="quote-breakdown-row">
              <span>Ngày phát hành</span>
              <strong>{date(invoiceModal.issuedAt)}</strong>
            </div>
            <div className="quote-breakdown-row">
              <span>Tiền thuê cơ bản</span>
              <strong>{money(invoiceModal.subtotal)}</strong>
            </div>
            <div className="quote-breakdown-row">
              <span>Phụ phí / Tài xế / Giao xe</span>
              <strong>
                {money(
                  Number(invoiceModal.surchargeAmount) +
                    Number(invoiceModal.driverFee) +
                    Number(invoiceModal.deliveryFee)
                )}
              </strong>
            </div>
            <div className="quote-breakdown-row">
              <span>Dịch vụ & Bảo hiểm</span>
              <strong>
                {money(Number(invoiceModal.platformServiceFee) + Number(invoiceModal.tripInsuranceFee))}
              </strong>
            </div>
            <div className="quote-breakdown-row">
              <span>Phát sinh & Khuyến mãi</span>
              <strong>
                +{money(invoiceModal.extraChargesTotal)} / −{money(invoiceModal.discountAmount)}
              </strong>
            </div>
            <div className="quote-breakdown-row">
              <span>Thuế GTGT (VAT)</span>
              <strong>{money(invoiceModal.vatAmount)}</strong>
            </div>
            <div
              className="quote-breakdown-row"
              style={{ paddingTop: 8, borderTop: "1px solid var(--line)" }}
            >
              <strong>Tổng thanh toán</strong>
              <strong style={{ fontSize: 17, color: "var(--brand-strong)" }}>
                {money(invoiceModal.total)}
              </strong>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function CustomerKycTab({
  docs,
  onSubmit,
  busy
}: {
  docs: CustomerDocument[];
  onSubmit: (e: FormEvent<HTMLFormElement>) => Promise<void>;
  busy: boolean;
}) {
  const idDoc = docs.find((d) => d.type === "IDENTITY");
  const licenseDoc = docs.find((d) => d.type === "DRIVER_LICENSE");

  return (
    <div className="workspace-split">
      <div className="surface-card" style={{ display: "grid", gap: 14 }}>
        <div>
          <span className="eyebrow">Điều kiện thuê xe tự lái</span>
          <h2 style={{ fontSize: 18, fontWeight: 750, marginTop: 2 }}>Trạng thái hồ sơ KYC</h2>
          <p className="muted-copy" style={{ marginTop: 4 }}>
            Cần được duyệt cả CCCD/Hộ chiếu và Giấy phép lái xe còn hạn phù hợp hạng xe.
          </p>
        </div>

        {[
          { title: "CCCD / Căn cước công dân", doc: idDoc },
          { title: "Giấy phép lái xe (GPLX)", doc: licenseDoc }
        ].map(({ title, doc }) => (
          <div key={title} className="history-row">
            <div className="history-row-top">
              <strong>
                <BadgeCheck size={15} style={{ verticalAlign: "text-bottom", marginRight: 5 }} />
                {title}
              </strong>
              <StatusBadge tone={doc ? statusTone(doc.status) : "neutral"}>
                {doc ? (labels[doc.status] ?? doc.status) : "Chưa nộp"}
              </StatusBadge>
            </div>
            {doc ? (
              <>
                <span>
                  Số: <strong className="mono">{doc.documentNumber}</strong>
                  {doc.licenseClass ? ` · Hạng ${doc.licenseClass}` : ""}
                </span>
                {doc.expiresAt && (
                  <small>Hết hạn: {new Date(doc.expiresAt).toLocaleDateString("vi-VN")}</small>
                )}
                {doc.rejectionReason && (
                  <small className="danger-text">Lý do từ chối: {doc.rejectionReason}</small>
                )}
              </>
            ) : (
              <small>Vui lòng điền thông tin bên cạnh để gửi duyệt.</small>
            )}
          </div>
        ))}
      </div>

      <div className="surface-card">
        <span className="eyebrow">Cập nhật giấy tờ</span>
        <h2 style={{ fontSize: 18, fontWeight: 750, marginTop: 2 }}>Nộp hồ sơ CCCD & GPLX</h2>
        <form className="live-form" onSubmit={(e) => void onSubmit(e)}>
          <div className="coordinate-fields">
            <label>
              Loại giấy tờ
              <select name="type" defaultValue="DRIVER_LICENSE">
                <option value="IDENTITY">CCCD / Căn cước</option>
                <option value="DRIVER_LICENSE">Giấy phép lái xe</option>
              </select>
            </label>
            <label>
              Hạng GPLX (nếu nộp bằng lái)
              <select name="licenseClass" defaultValue="B2">
                <option value="A1">A1 (Xe máy ≤175cc)</option>
                <option value="A2">A2 (Mô tô phân khối lớn)</option>
                <option value="B1">B1 (Ô tô số tự động)</option>
                <option value="B2">B2 (Ô tô số tự động & số sàn)</option>
                <option value="C">C (Tải & Ô tô)</option>
                <option value="D">D (7-30 chỗ)</option>
              </select>
            </label>
          </div>
          <div className="coordinate-fields">
            <label>
              Số giấy tờ / Số GPLX
              <input name="documentNumber" required minLength={5} placeholder="VD: 079200012345" />
            </label>
            <label>
              Ngày hết hạn
              <input name="expiresAt" type="date" />
            </label>
          </div>
          <button className="primary-button" disabled={busy}>
            <ShieldCheck size={16} /> Gửi duyệt KYC
          </button>
        </form>
      </div>
    </div>
  );
}

export function CustomerWalletTab({
  wallet,
  topUpAmount,
  setTopUpAmount,
  onTopUp,
  busy
}: {
  wallet: CustomerWallet;
  topUpAmount: string;
  setTopUpAmount: (val: string) => void;
  onTopUp: (e: FormEvent) => Promise<void>;
  busy: boolean;
}) {
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <section className="metric-grid">
        <article className="metric-card hero-kpi">
          <div className="metric-card-top">
            <span>Số dư khả dụng</span>
            <span className="metric-icon metric-green">
              <Wallet size={17} />
            </span>
          </div>
          <strong>{money(wallet.availableBalance)}</strong>
          <small>Sẵn sàng thanh toán & giữ cọc thuê xe</small>
        </article>
        <article className="metric-card liability-kpi">
          <div className="metric-card-top">
            <span>Đang giữ (Thuê + Cọc thế chấp)</span>
            <span className="metric-icon metric-amber">
              <ShieldCheck size={17} />
            </span>
          </div>
          <strong>{money(wallet.heldBalance)}</strong>
          <small>Tự động hoàn lại sau khi trả xe an toàn</small>
        </article>
        <article className="metric-card">
          <div className="metric-card-top">
            <span>Chờ hoàn tiền</span>
            <span className="metric-icon metric-aqua">
              <QrCode size={17} />
            </span>
          </div>
          <strong>{money(wallet.pendingSettlement)}</strong>
          <small>Đang xử lý hoàn trả về ví</small>
        </article>
        <article className="metric-card">
          <div className="metric-card-top">
            <span>Công nợ phát sinh</span>
            <span className="metric-icon metric-coral">
              <FileText size={17} />
            </span>
          </div>
          <strong>{money(wallet.platformReceivable)}</strong>
          <small>Phí phát sinh chưa tất toán (nếu có)</small>
        </article>
      </section>

      <div className="workspace-split">
        <div className="surface-card" style={{ display: "grid", gap: 14 }}>
          <div>
            <span className="eyebrow">Nạp ví tự động</span>
            <h2 style={{ fontSize: 18, fontWeight: 750, marginTop: 2 }}>Nạp tiền qua VietQR</h2>
          </div>
          <form className="live-form" onSubmit={(e) => void onTopUp(e)} style={{ margin: 0 }}>
            <label>
              Số tiền nạp (VNĐ)
              <input
                type="number"
                min={10_000}
                step={10_000}
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                required
              />
            </label>
            <div className="filter-pills">
              {[500_000, 1_000_000, 2_000_000, 5_000_000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`filter-chip ${Number(topUpAmount) === preset ? "active" : ""}`}
                  onClick={() => setTopUpAmount(String(preset))}
                >
                  {money(preset)}
                </button>
              ))}
            </div>
            <button className="primary-button" disabled={busy}>
              <QrCode size={16} /> Tạo mã VietQR nạp tiền
            </button>
          </form>

          {wallet.pendingTopUps.length > 0 && (
            <div className="history-list">
              <strong style={{ fontSize: 13 }}>Lệnh nạp đang chờ chuyển khoản</strong>
              {wallet.pendingTopUps.map((t) => (
                <div className="history-row" key={t.id}>
                  <div className="history-row-top">
                    <strong className="tabular">Nạp {money(t.amount)}</strong>
                    <StatusBadge tone="warning">Chờ thanh toán</StatusBadge>
                  </div>
                  <span>
                    Mã GD: <code className="mono">{t.paymentReference}</code>
                  </span>
                  <small>Hết hạn: {date(t.expiresAt)}</small>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card" style={{ display: "grid", gap: 12 }}>
          <div>
            <span className="eyebrow">Sao kê 4 ngăn</span>
            <h2 style={{ fontSize: 18, fontWeight: 750, marginTop: 2 }}>Lịch sử giao dịch ví</h2>
          </div>
          <div className="history-list">
            {wallet.transactions.slice(0, 15).map((tx) => (
              <div className="history-row" key={tx.id}>
                <div className="history-row-top">
                  <strong>{labels[tx.type] ?? tx.type}</strong>
                  <strong className="tabular">{money(tx.amount)}</strong>
                </div>
                <span>{tx.description || "Giao dịch hệ thống"}</span>
                <small>{date(tx.createdAt)}</small>
              </div>
            ))}
            {!wallet.transactions.length && <p className="empty-copy">Chưa phát sinh giao dịch ví.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
