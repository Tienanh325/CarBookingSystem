import { FinePanel } from "../fines/FinePanel";
import { RentalOperations as Exceptions } from "../RentalOperations";
import { DisputePanel, hasDispute } from "../DisputePanel";
import { InspectionFields, readPhotos, DamageClaim, readDamageClaim } from "../Evidence";
import { DisputeForm } from "../AdminStitchScreens";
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
      setCancelReason("");
      setDriverId("");
      setError("");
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
      photos: readPhotos(f)
    });
  }

  async function submitB2cCheckOut(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await act(`/admin/rentals/${rentalId}/check-out`, {
      legSequence: selected?.legs?.at(-1)?.sequence,
      photos: readPhotos(f),
      odometerKm: Number(f.get("odometerKm")),
      fuelLevelPct: Number(f.get("fuelLevelPct")),
      conditionNotes: String(f.get("conditionNotes") || ""),
      extraCharges: readDamageClaim(f)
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
                    Doanh thu thuần: {money(r.platformNetRevenue)} · Cọc: {money(r.depositHeldAmount)}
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
            {canManageRentals && selected.vehicleId && selected.status === "COMPLETED" && (
              <FinePanel key={"fine-" + selected.id} rentalId={selected.id} />
            )}
            {canManageRentals && selected.status === "IN_RENTAL" && selected.vehicleId && (
              <Exceptions key={selected.id} rentalId={selected.id} canManage />
            )}
            {canManageRentals && selected.status === "COMPLETED" && hasDispute(selected) && (
              <DisputePanel key={selected.id} rental={selected} readOnly />
            )}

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
              !(
                selected.status === "READY_FOR_HANDOVER" &&
                selected.inspections?.some((i) => i.type === "CHECK_IN" && i.photos?.some((p) => p.objectKey))
              ) &&
              ["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(selected.status) && (
                <form
                  key={selected.id + "In"}
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                  onSubmit={(e) => void submitB2cCheckIn(e, selected.id)}
                >
                  <InspectionFields path={`/admin/rentals/${selected.id}/photos/CHECK_IN`} />
                  <strong style={{ fontSize: 14 }}>Bàn giao xe công ty</strong>
                  <div className="coordinate-fields">
                    <label>
                      Số công tơ mét khi giao (km)
                      <input name="odometerKm" type="number" required min={0} />
                    </label>
                    <label>
                      Nhiên liệu / Pin (%)
                      <input
                        name="fuelLevelPct"
                        type="number"

                        required
                        min={0}
                        max={100}
                      />
                    </label>
                  </div>
                  <div className="coordinate-fields">
                    <input
                      name="pin"
                      inputMode="numeric"
                      pattern="[0-9]{4}"
                      maxLength={4}
                      placeholder="Mã bàn giao 4 số (nếu có)"
                    />
                    <input name="conditionNotes" placeholder="Ghi chú giao xe..." />
                  </div>
                  <button className="primary-button compact" disabled={busy}>
                    Xác nhận bàn giao xe
                  </button>
                </form>
              )}

            {canManageRentals &&
              selected.vehicle?.ownershipType === "PLATFORM" &&
              ["IN_RENTAL", "OVERDUE"].includes(selected.status) && (
                <form
                  key={selected.id + "Out" + (selected.legs?.length ?? 0)}
                  className="live-form surface-card"
                  style={{ background: "var(--surface-subtle)", margin: 0 }}
                  onSubmit={(e) => void submitB2cCheckOut(e, selected.id)}
                >
                  <InspectionFields path={`/admin/rentals/${selected.id}/photos/CHECK_OUT`} />
                  <strong style={{ fontSize: 14 }}>Nhận lại xe công ty</strong>
                  <div className="coordinate-fields">
                    <label>
                      Số công tơ mét khi trả (km)
                      <input name="odometerKm" type="number" required min={0} />
                    </label>
                    <label>
                      Nhiên liệu / Pin (%)
                      <input
                        name="fuelLevelPct"
                        type="number"

                        required
                        min={0}
                        max={100}
                      />
                    </label>
                  </div>
                  {selected.vehicleId && <DamageClaim />}
                  <input name="conditionNotes" placeholder="Ghi chú thu hồi xe..." />
                  <button className="primary-button compact" disabled={busy}>
                    Xác nhận đã nhận lại xe
                  </button>
                </form>
              )}

            {canManageRentals && selected.status === "DISPUTED" && (
              <DisputeForm
                key={selected.id}
                rental={selected}
                canManage={canManageRentals}
                done={() => {
                  setSelected(null);
                  void resource.reload();
                }}
              />
            )}

            {canManageRentals &&
              !selected.legs?.length &&
              ![
                "DISPUTED",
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
                    Quản trị viên hủy đơn khẩn cấp
                    <input
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Lý do hủy đơn (tối thiểu 3 ký tự)..."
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
