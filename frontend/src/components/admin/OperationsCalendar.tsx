import { useState, type FormEvent } from "react";
import { useResource } from "../../services/live";
import { mutate } from "../../services/api";
import { labels } from "../../types";
import { RentalDocuments } from "../RentalDocuments";
import { ResourcePicker } from "./ResourcePicker";
import { OperationQueue, RentalOperations } from "../RentalOperations";

type Event = {
  id: string;
  recordId: string;
  kind: "RENTAL" | "BLOCK";
  startAt: string;
  endAt: string;
  vehicleId: string | null;
  driverId: string | null;
  vehicleLabel: string;
  driverLabel: string;
  label: string;
  status: string;
  bufferMinutes: number;
  locking: boolean;
  note?: string | null;
};
type Calendar = {
  events: Event[];
  conflicts: {
    total: number;
    truncated: boolean;
    items: { firstId: string; secondId: string; resource: "VEHICLE" | "DRIVER" }[];
  };
};
type CheckResult = {
  available: boolean;
  bufferMinutes: number;
  vehicleRentals: { id: string; bookingCode: string }[];
  blocks: { id: string; reason: string }[];
  driverRentals: { id: string; bookingCode: string }[];
};
const reasons: Record<string, string> = {
  MAINTENANCE: "Bảo dưỡng",
  REPAIR: "Sửa chữa",
  OWNER_USE: "Chủ xe sử dụng",
  OTHER: "Lịch chặn khác"
};
const localInput = (value: string | Date) =>
  new Date(new Date(value).getTime() + 7 * 3600000).toISOString().slice(0, 16);
const iso = (value: string) => new Date(`${value}:00+07:00`).toISOString();
const dayIso = (day: string) => `${day}T00:00:00+07:00`;
const time = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false });

export function OperationsCalendar({
  canManageBlocks,
  canAssign
}: {
  canManageBlocks: boolean;
  canAssign: boolean;
}) {
  const [firstDay, setFirstDay] = useState(() => localInput(new Date()).slice(0, 10));
  const [days, setDays] = useState(7);
  const [vehicle, setVehicle] = useState({ id: "", label: "" });
  const [driver, setDriver] = useState({ id: "", label: "" });
  const [includeInactive, setIncludeInactive] = useState(false);
  const start = firstDay ? new Date(dayIso(firstDay)) : null;
  const end = start ? new Date(start.getTime() + days * 86400000) : null;
  const calendar = useResource<Calendar>(
    start && end
      ? `/admin/operations/calendar?startAt=${encodeURIComponent(start.toISOString())}&endAt=${encodeURIComponent(end.toISOString())}&includeInactive=${includeInactive}${vehicle.id ? `&vehicleId=${vehicle.id}` : ""}${driver.id ? `&driverId=${driver.id}` : ""}`
      : null
  );
  const [selected, setSelected] = useState<Event | null>(null);
  const [blockVehicle, setBlockVehicle] = useState({ id: "", label: "" });
  const [blockStart, setBlockStart] = useState(() => `${localInput(new Date()).slice(0, 10)}T08:00`);
  const [blockEnd, setBlockEnd] = useState(() => `${localInput(new Date()).slice(0, 10)}T17:00`);
  const [reason, setReason] = useState("MAINTENANCE");
  const [note, setNote] = useState("");
  const [assignDriver, setAssignDriver] = useState({ id: "", label: "" });
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editing = selected?.kind === "BLOCK" ? selected : null;
  const selectedRental =
    selected?.kind === "RENTAL" ? calendar.data?.events.find((event) => event.id === selected.id) : null;
  const dayList = start
    ? Array.from({ length: days }, (_, index) => new Date(start.getTime() + index * 86400000))
    : [];

  function choose(event: Event | null) {
    setSelected(event);
    setCheck(null);
    setError("");
    setNotice("");
    setConfirmDelete(false);
    if (event?.kind === "BLOCK") {
      setBlockVehicle({ id: event.vehicleId ?? "", label: event.vehicleLabel });
      setBlockStart(localInput(event.startAt));
      setBlockEnd(localInput(event.endAt));
      setReason(event.status);
      setNote(event.note ?? "");
    }
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function blockBody() {
    if (!blockVehicle.id || !blockStart || !blockEnd) throw new Error("Chọn xe và đủ thời gian bảo dưỡng.");
    return { startAt: iso(blockStart), endAt: iso(blockEnd), reason, note };
  }
  async function saveBlock(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      const body = blockBody();
      await mutate(
        editing ? `/admin/operations/maintenance/${editing.recordId}` : "/admin/operations/maintenance",
        editing ? body : { ...body, vehicleId: blockVehicle.id },
        editing ? "PATCH" : "POST"
      );
      setSelected(null);
      setCheck(null);
      setNotice("Đã lưu lịch bảo dưỡng/chặn xe.");
      await calendar.reload();
    });
  }
  return (
    <div className="space-y-6">
      <OperationQueue canManage={canAssign} />
      <section className="panel space-y-4" aria-label="Bộ lọc lịch vận hành">
        <p>
          Giờ Việt Nam (UTC+7). Kiểm tra lịch xe có tính thời gian chuẩn bị; lịch tài xế dùng giờ nhận/trả.
          Kết quả kiểm tra trước không giữ chỗ; hệ thống kiểm tra lại khi lưu.
        </p>
        <div className="grid gap-4 md:grid-cols-4">
          <label>
            Ngày bắt đầu
            <input
              type="date"
              value={firstDay}
              onChange={(event) => {
                setFirstDay(event.target.value);
                choose(null);
              }}
            />
          </label>
          <label>
            Khoảng xem
            <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
              <option value={1}>Một ngày</option>
              <option value={7}>Bảy ngày</option>
              <option value={31}>31 ngày</option>
            </select>
          </label>
          <ResourcePicker
            kind="vehicle"
            label="Lọc xe"
            value={vehicle.id}
            selectedLabel={vehicle.label}
            change={(id, label) => {
              setVehicle({ id, label });
              choose(null);
            }}
          />
          <ResourcePicker
            kind="driver"
            label="Lọc tài xế"
            value={driver.id}
            selectedLabel={driver.label}
            change={(id, label) => {
              setDriver({ id, label });
              choose(null);
            }}
          />
        </div>
        <label className="flex gap-2">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(event) => setIncludeInactive(event.target.checked)}
          />
          Hiện cả đơn đã hoàn tất, hủy hoặc hết thời gian giữ chỗ
        </label>
        <button className="secondary-button" onClick={() => void calendar.reload()}>
          Tải lại lịch
        </button>
        {calendar.error && <p role="alert">{calendar.error}</p>}
        {calendar.loading && <p role="status">Đang tải lịch…</p>}
      </section>
      {calendar.data && (
        <>
          <section className="panel" aria-label="Xung đột lịch hiện tại">
            <h2 className="font-bold">
              {calendar.data.conflicts.total
                ? `${calendar.data.conflicts.total} xung đột cần xử lý`
                : "Không phát hiện xung đột trong khoảng đang xem"}
            </h2>
            {calendar.data.conflicts.items.map((conflict, index) => (
              <p key={index}>
                {conflict.resource === "VEHICLE" ? "Xe" : "Tài xế"}:{" "}
                {calendar.data!.events.find((event) => event.id === conflict.firstId)?.label} ↔{" "}
                {calendar.data!.events.find((event) => event.id === conflict.secondId)?.label}
              </p>
            ))}
            {calendar.data.conflicts.truncated && (
              <p>Đang hiển thị 200 xung đột đầu tiên. Hãy lọc xe/tài xế để xem chi tiết.</p>
            )}
          </section>
          <section className="overflow-x-auto" aria-label="Lịch vận hành tập trung">
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: `repeat(${days}, minmax(220px, 1fr))` }}
            >
              {dayList.map((day) => {
                const next = new Date(day.getTime() + 86400000);
                const entries = calendar.data!.events.filter(
                  (event) => new Date(event.startAt) < next && new Date(event.endAt) > day
                );
                return (
                  <section key={day.toISOString()} className="panel space-y-3">
                    <h3 className="font-bold">
                      {day.toLocaleDateString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                        weekday: "short",
                        day: "2-digit",
                        month: "2-digit"
                      })}
                    </h3>
                    {!entries.length && <p>Không có lịch trong ngày.</p>}
                    {entries.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => choose(event)}
                        className={`block w-full text-left border rounded-xl p-3 space-y-1 ${event.kind === "BLOCK" ? "bg-amber-50" : "bg-slate-50"}`}
                      >
                        <strong className="block">{reasons[event.label] ?? event.label}</strong>
                        <span className="block">
                          {time(event.startAt)} – {time(event.endAt)}
                        </span>
                        <span className="block">{event.vehicleLabel}</span>
                        <span className="block">{event.driverLabel}</span>
                        <span className="block">
                          {reasons[event.status] ?? labels[event.status] ?? event.status}
                        </span>
                        <span className="block text-xs">
                          {event.locking ? "Đang chặn lịch" : "Không chặn lịch"} · Chuẩn bị xe:{" "}
                          {event.bufferMinutes} phút
                        </span>
                      </button>
                    ))}
                  </section>
                );
              })}
            </div>
          </section>
        </>
      )}
      {(error || notice) && <p role={error ? "alert" : "status"}>{error || notice}</p>}
      {check && (
        <section className="panel" aria-label="Kết quả kiểm tra lịch">
          <h3>{check.available ? "Khoảng thời gian không trùng lịch" : "Có xung đột lịch"}</h3>
          {check.vehicleRentals.map((item) => (
            <p key={item.id}>Xe trùng đơn {item.bookingCode}</p>
          ))}
          {check.driverRentals.map((item) => (
            <p key={item.id}>Tài xế trùng đơn {item.bookingCode}</p>
          ))}
          {check.blocks.map((item) => (
            <p key={item.id}>
              Trùng {reasons[item.reason] ?? item.reason} · {item.id}
            </p>
          ))}
        </section>
      )}
      {selectedRental && (
        <section className="panel space-y-4" aria-label="Điều phối đơn đã chọn">
          <h2>Điều phối {selectedRental.label}</h2>
          <p>
            {time(selectedRental.startAt)} – {time(selectedRental.endAt)} · {selectedRental.driverLabel}
          </p>
          {canAssign &&
            ["CONFIRMED", "DRIVER_ASSIGNED", "PENDING_CONFIRMATION"].includes(selectedRental.status) && (
              <>
                <ResourcePicker
                  kind="driver"
                  label="Tài xế phân công"
                  value={assignDriver.id}
                  selectedLabel={assignDriver.label}
                  change={(id, label) => {
                    setAssignDriver({ id, label });
                    setCheck(null);
                  }}
                />
                <div className="flex gap-3">
                  <button
                    className="secondary-button"
                    disabled={busy || !assignDriver.id}
                    onClick={() =>
                      void run(async () => {
                        setCheck(
                          await mutate<CheckResult>("/admin/operations/check", {
                            kind: "RENTAL",
                            driverId: assignDriver.id,
                            startAt: selectedRental.startAt,
                            endAt: selectedRental.endAt,
                            excludeRentalId: selectedRental.recordId
                          })
                        );
                      })
                    }
                  >
                    Kiểm tra lịch tài xế
                  </button>
                  <button
                    className="primary-button"
                    disabled={busy || !assignDriver.id}
                    onClick={() =>
                      void run(async () => {
                        await mutate(`/admin/rentals/${selectedRental.recordId}/assign-driver`, {
                          driverId: assignDriver.id
                        });
                        setCheck(null);
                        setNotice("Đã phân công tài xế.");
                        await calendar.reload();
                      })
                    }
                  >
                    Phân công tài xế
                  </button>
                </div>
              </>
            )}
          <RentalOperations
            key={`operations-${selectedRental.recordId}`}
            rentalId={selectedRental.recordId}
            canManage={canAssign}
          />
          <RentalDocuments key={selectedRental.recordId} rentalId={selectedRental.recordId} />
        </section>
      )}
      {canManageBlocks && (
        <section className="panel space-y-4" aria-label="Quản lý bảo dưỡng">
          <h2>{editing ? "Sửa lịch bảo dưỡng/chặn xe" : "Thêm lịch bảo dưỡng/chặn xe"}</h2>
          <button className="secondary-button" onClick={() => choose(null)}>
            Tạo lịch mới
          </button>
          <form onSubmit={saveBlock} className="space-y-3" onChange={() => setCheck(null)}>
            {editing ? (
              <p>Xe: {editing.vehicleLabel}</p>
            ) : (
              <ResourcePicker
                kind="vehicle"
                label="Xe bảo dưỡng"
                value={blockVehicle.id}
                selectedLabel={blockVehicle.label}
                change={(id, label) => setBlockVehicle({ id, label })}
              />
            )}
            <div className="grid gap-3 md:grid-cols-2">
              <label>
                Bắt đầu bảo dưỡng
                <input
                  type="datetime-local"
                  required
                  value={blockStart}
                  onChange={(event) => setBlockStart(event.target.value)}
                />
              </label>
              <label>
                Kết thúc bảo dưỡng
                <input
                  type="datetime-local"
                  required
                  value={blockEnd}
                  onChange={(event) => setBlockEnd(event.target.value)}
                />
              </label>
            </div>
            <label className="block">
              Loại lịch chặn
              <select value={reason} onChange={(event) => setReason(event.target.value)}>
                {Object.entries(reasons).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Ghi chú
              <textarea maxLength={255} value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const body = blockBody();
                    setCheck(
                      await mutate<CheckResult>("/admin/operations/check", {
                        ...body,
                        kind: "BLOCK",
                        vehicleId: blockVehicle.id,
                        ...(editing ? { excludeBlockId: editing.recordId } : {})
                      })
                    );
                  })
                }
              >
                Kiểm tra lịch xe
              </button>
              <button type="submit" className="primary-button" disabled={busy}>
                Lưu lịch bảo dưỡng
              </button>
            </div>
          </form>
          {editing && (
            <div className="space-y-2">
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={confirmDelete}
                  onChange={(event) => setConfirmDelete(event.target.checked)}
                />
                Xác nhận xóa lịch chặn đang chọn
              </label>
              <button
                className="secondary-button"
                disabled={busy || !confirmDelete}
                onClick={() =>
                  void run(async () => {
                    await mutate(`/admin/operations/maintenance/${editing.recordId}`, {}, "DELETE");
                    choose(null);
                    setNotice("Đã xóa lịch chặn.");
                    await calendar.reload();
                  })
                }
              >
                Xóa lịch chặn
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
