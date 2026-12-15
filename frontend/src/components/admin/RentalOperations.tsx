import { useState, type FormEvent } from "react";
import { Eye, RefreshCw } from "lucide-react";

import { Feedback, Modal, Pager, RentalDetails, SearchControl } from "../LiveUI";

import { StatusBadge, statusTone } from "../StatusBadge";
import { apiRequest, mutate } from "../../services/api";
import { useResource } from "../../services/live";

import {
  labels,
  money,
  rentalSourceLabel,
  rentalVehiclePlate,
  rentalVehicleTitle,
  type Driver,
  type Page,
  type RentalBooking
} from "../../types";

function Badge({ status }: { status: string }) {
  return <StatusBadge tone={statusTone(status)}>{labels[status] ?? status}</StatusBadge>;
}

export function RentalsAdminView({ canManageRentals }: { canManageRentals: boolean }) {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<RentalBooking | null>(null);
  const [driverId, setDriverId] = useState("");
  const [disputeNote, setDisputeNote] = useState("");
  const [chargeDecisions, setChargeDecisions] = useState<Record<string, "CONFIRMED" | "WAIVED">>({});
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const resource = useResource<Page<RentalBooking>>(
    `/admin/rentals?${new URLSearchParams({ search, status, page: String(page), limit: "10" })}`
  );
  const drivers = useResource<Page<Driver>>("/admin/drivers?status=APPROVED&limit=100");

  async function inspect(id: string) {
    try {
      const detail = await apiRequest<RentalBooking>(`/admin/rentals/${id}`);
      setSelected(detail);
      const initialDecisions: Record<string, "CONFIRMED" | "WAIVED"> = {};
      for (const c of detail.extraCharges ?? []) initialDecisions[c.id] = "CONFIRMED";
      setChargeDecisions(initialDecisions);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function act(path: string, body: unknown = {}) {
    setBusy(true);
    setError("");
    try {
      const updated = await mutate<RentalBooking>(path, body);
      setSelected(updated);
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitB2cCheckIn(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await act(`/admin/rentals/${rentalId}/check-in`, {
      odometerKm: Number(f.get("odometerKm")),
      fuelLevelPct: Number(f.get("fuelLevelPct")),
      conditionNotes: String(f.get("conditionNotes") || ""),
      ...(f.get("pin") ? { pin: String(f.get("pin")) } : {}),
      photos: []
    });
  }

  async function submitB2cCheckOut(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await act(`/admin/rentals/${rentalId}/check-out`, {
      odometerKm: Number(f.get("odometerKm")),
      fuelLevelPct: Number(f.get("fuelLevelPct")),
      conditionNotes: String(f.get("conditionNotes") || ""),
      extraCharges: []
    });
  }

  return (
    <section className="data-panel">
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm mã GRT-, tên khách, biển số..."
        />
        <select
          className="select-control"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          {[
            "PENDING_PAYMENT",
            "PENDING_CONFIRMATION",
            "CONFIRMED",
            "DRIVER_ASSIGNED",
            "READY_FOR_HANDOVER",
            "IN_RENTAL",
            "RETURN_INSPECTION",
            "DISPUTED",
            "COMPLETED",
            "CANCELLED_BY_CUSTOMER",
            "CANCELLED_BY_SYSTEM"
          ].map((s) => (
            <option key={s} value={s}>
              {labels[s] ?? s}
            </option>
          ))}
        </select>
        <button className="icon-button" aria-label="Làm mới" onClick={() => void resource.reload()}>
          <RefreshCw size={16} />
        </button>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table live-records">
          <thead>
            <tr>
              <th>Mã đơn / Khách hàng</th>
              <th>Xe & Hình thức</th>
              <th>Giá trị & Lợi nhuận</th>
              <th>Trạng thái</th>
              <th>Xem</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong className="mono">{r.bookingCode}</strong>
                  <small className="record-id">
                    {r.customer.fullName} · {r.customer.phone}
                  </small>
                </td>
                <td>
                  <strong>
                    <span className="mono">{rentalVehiclePlate(r)}</span> · {rentalVehicleTitle(r)}
                  </strong>
                  <small className="record-id">
                    {rentalSourceLabel(r)} · {labels[r.rentalMode] ?? r.rentalMode}
                  </small>
                </td>
                <td className="tabular">
                  <strong>{money(r.finalTotal ?? r.estimatedRentalTotal)}</strong>
                  <small className="record-id">
                    DT thuần: {money(r.platformNetRevenue)} · Cọc: {money(r.depositHeldAmount)}
                  </small>
                </td>
                <td>
                  <Badge status={r.status} />
                </td>
                <td>
                  <button
                    className="icon-button"
                    aria-label="Chi tiết đơn"
                    onClick={() => void inspect(r.id)}
                  >
                    <Eye size={17} />
                  </button>
                </td>
              </tr>
            ))}
            {resource.data && resource.data.items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={5}>Không tìm thấy dữ liệu phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} change={setPage} />

      {selected && (
        <Modal title={`Chi tiết đơn ${selected.bookingCode}`} close={() => setSelected(null)}>
          <div style={{ display: "grid", gap: 16 }}>
            <Feedback error={error} />
            <RentalDetails rental={selected} />

            {canManageRentals &&
              (selected.rentalMode === "WITH_DRIVER" || selected.rentalMode === "DRIVER_ONLY") &&
              ["CONFIRMED", "DRIVER_ASSIGNED"].includes(selected.status) && (
                <div
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                >
                  <label>
                    Phân công tài xế ({labels[selected.rentalMode] ?? selected.rentalMode})
                    <select value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                      <option value="">Chọn tài xế...</option>
                      {drivers.data?.items.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.user.fullName} ({d.licenseClass ?? "B2"} · {labels[d.onlineStatus]})
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="primary-button"
                    disabled={busy || !driverId}
                    onClick={() => void act(`/admin/rentals/${selected.id}/assign-driver`, { driverId })}
                  >
                    Gán tài xế cho đơn
                  </button>
                </div>
              )}

            {canManageRentals &&
              selected.vehicle?.ownershipType === "PLATFORM" &&
              ["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(selected.status) && (
                <form
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                  onSubmit={(e) => void submitB2cCheckIn(e, selected.id)}
                >
                  <strong style={{ fontSize: 14 }}>Check-in Đội xe Công ty (B2C)</strong>
                  <div className="coordinate-fields">
                    <label>
                      ODO giao (km)
                      <input name="odometerKm" type="number" defaultValue={10000} required min={0} />
                    </label>
                    <label>
                      Nhiên liệu / Pin (%)
                      <input
                        name="fuelLevelPct"
                        type="number"
                        defaultValue={100}
                        required
                        min={0}
                        max={100}
                      />
                    </label>
                  </div>
                  <div className="coordinate-fields">
                    <input name="pin" maxLength={4} placeholder="PIN 4 số (tùy chọn)" />
                    <input name="conditionNotes" placeholder="Ghi chú giao xe..." />
                  </div>
                  <button className="primary-button compact" disabled={busy}>
                    Xác nhận Check-in B2C
                  </button>
                </form>
              )}

            {canManageRentals &&
              selected.vehicle?.ownershipType === "PLATFORM" &&
              ["IN_RENTAL", "OVERDUE"].includes(selected.status) && (
                <form
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                  onSubmit={(e) => void submitB2cCheckOut(e, selected.id)}
                >
                  <strong style={{ fontSize: 14 }}>Check-out Đội xe Công ty (B2C)</strong>
                  <div className="coordinate-fields">
                    <label>
                      ODO trả (km)
                      <input name="odometerKm" type="number" defaultValue={10120} required min={0} />
                    </label>
                    <label>
                      Nhiên liệu / Pin (%)
                      <input
                        name="fuelLevelPct"
                        type="number"
                        defaultValue={100}
                        required
                        min={0}
                        max={100}
                      />
                    </label>
                  </div>
                  <input name="conditionNotes" placeholder="Ghi chú thu hồi xe..." />
                  <button className="primary-button compact" disabled={busy}>
                    Hoàn tất Check-out B2C
                  </button>
                </form>
              )}

            {canManageRentals && selected.status === "DISPUTED" && (
              <div
                className="live-form surface-card"
                style={{ background: "var(--surface-subtle)", margin: 0 }}
              >
                <strong style={{ fontSize: 14 }}>Phán quyết tranh chấp từng khoản phí</strong>
                {(selected.extraCharges ?? []).map((c) => (
                  <div
                    key={c.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 10px",
                      border: "1px solid var(--line)",
                      borderRadius: 8,
                      background: "var(--surface)"
                    }}
                  >
                    <div style={{ fontSize: 12.5 }}>
                      <strong>{labels[c.category] ?? c.category}</strong> · {money(c.amount)}
                      <small style={{ display: "block", color: "var(--muted)" }}>{c.description}</small>
                    </div>
                    <select
                      value={chargeDecisions[c.id] ?? "CONFIRMED"}
                      onChange={(e) =>
                        setChargeDecisions((prev) => ({
                          ...prev,
                          [c.id]: e.target.value as "CONFIRMED" | "WAIVED"
                        }))
                      }
                      style={{ width: "auto", minWidth: 130 }}
                    >
                      <option value="CONFIRMED">Chấp nhận thu</option>
                      <option value="WAIVED">Miễn giảm (Waive)</option>
                    </select>
                  </div>
                ))}
                <label>
                  Ghi chú phán quyết của Admin
                  <input
                    value={disputeNote}
                    onChange={(e) => setDisputeNote(e.target.value)}
                    placeholder="Ghi chú xử lý tranh chấp..."
                  />
                </label>
                <button
                  className="primary-button"
                  disabled={busy || disputeNote.trim().length < 3}
                  onClick={() =>
                    void act(`/admin/rentals/${selected.id}/resolve-dispute`, {
                      note: disputeNote,
                      resolutions: (selected.extraCharges ?? []).map((c) => ({
                        chargeId: c.id,
                        status: chargeDecisions[c.id] ?? "CONFIRMED"
                      }))
                    })
                  }
                >
                  Chốt phán quyết & Tất toán đơn
                </button>
              </div>
            )}

            {canManageRentals &&
              ![
                "COMPLETED",
                "CANCELLED_BY_CUSTOMER",
                "CANCELLED_BY_OWNER",
                "CANCELLED_BY_SYSTEM",
                "EXPIRED"
              ].includes(selected.status) && (
                <div
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                >
                  <label>
                    Hủy đơn khẩn cấp bởi Admin
                    <input
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Lý do Admin hủy đơn (tối thiểu 3 ký tự)..."
                    />
                  </label>
                  <button
                    className="secondary-button danger-text"
                    disabled={busy || cancelReason.trim().length < 3}
                    onClick={() => void act(`/admin/rentals/${selected.id}/cancel`, { reason: cancelReason })}
                  >
                    Hủy đơn & Hoàn cọc hệ thống
                  </button>
                </div>
              )}
          </div>
        </Modal>
      )}
    </section>
  );
}
