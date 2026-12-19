import { Timeline, parties, type CaseHistory } from "./DisputePanel";
import { EvidencePhoto } from "./Evidence";
import { useMemo, useState } from "react";
import { mutate } from "../services/api";
import { useResource } from "../services/live";
import {
  labels,
  money,
  rentalVehiclePlate,
  rentalVehicleTitle,
  terminal,
  type Driver,
  type Page,
  type RentalBooking
} from "../types";
import { Feedback, Modal } from "./LiveUI";

type SosItem = {
  id: string;
  rentalId?: string | null;
  status: string;
  message?: string | null;
  lat?: string | null;
  lng?: string | null;
  createdAt: string;
  user?: { fullName: string; phone: string };
};

export function AdminDispatchGpsView({ canManageRentals }: { canManageRentals: boolean }) {
  const rentalsRes = useResource<Page<RentalBooking>>("/admin/rentals?limit=30");
  const driversRes = useResource<Page<Driver>>("/admin/drivers?status=APPROVED&limit=50");
  const sosRes = useResource<Page<SosItem>>("/safety/sos?limit=10");

  const [selectedRentalId, setSelectedRentalId] = useState("");
  const [assignDriverId, setAssignDriverId] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "WAITING" | "ALERT">("ALL");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const allRentals = useMemo(() => rentalsRes.data?.items ?? [], [rentalsRes.data]);
  const allDrivers = useMemo(() => driversRes.data?.items ?? [], [driversRes.data]);
  const sosAlerts = useMemo(() => sosRes.data?.items ?? [], [sosRes.data]);

  const activeRentals = useMemo(() => allRentals.filter((r) => !terminal(r.status)), [allRentals]);
  const pendingDriverRentals = useMemo(
    () =>
      allRentals.filter(
        (r) =>
          ["CONFIRMED", "PENDING_CONFIRMATION"].includes(r.status) &&
          (r.rentalMode === "WITH_DRIVER" || r.rentalMode === "DRIVER_ONLY") &&
          !r.driverId
      ),
    [allRentals]
  );

  const filteredRentals = useMemo(() => {
    if (statusFilter === "ACTIVE") return activeRentals;
    if (statusFilter === "WAITING") return pendingDriverRentals;
    if (statusFilter === "ALERT") {
      return allRentals.filter((r) => ["OVERDUE", "DISPUTED"].includes(r.status));
    }
    return allRentals;
  }, [statusFilter, allRentals, activeRentals, pendingDriverRentals]);

  const selectedSummary =
    filteredRentals.find((r) => r.id === selectedRentalId) ??
    (statusFilter === "ALL" ? (pendingDriverRentals[0] ?? activeRentals[0]) : undefined) ??
    filteredRentals[0];
  const selectedDetail = useResource<RentalBooking>(
    selectedSummary ? "/admin/rentals/" + selectedSummary.id : null
  );
  const current =
    selectedDetail.data && selectedDetail.data.id === selectedSummary?.id
      ? selectedDetail.data
      : selectedSummary;
  async function assignDriver() {
    if (!current || !assignable || !assignDriverId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(`/admin/rentals/${current.id}/assign-driver`, { driverId: assignDriverId });
      setNotice(`Đã điều phối tài xế cho đơn #${current.bookingCode}!`);
      await Promise.all([rentalsRes.reload(), driversRes.reload(), selectedDetail.reload()]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const driver = allDrivers.find((v) => v.id === current?.driverId) ?? current?.driver;
  const location = driver?.location;
  const assignable =
    current &&
    current.rentalMode !== "SELF_DRIVE" &&
    ["CONFIRMED", "PENDING_CONFIRMATION", "DRIVER_ASSIGNED"].includes(current.status);
  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <h2>Điều phối đơn thuê</h2>
        <button
          className="secondary-button"
          onClick={() =>
            void Promise.all([
              rentalsRes.reload(),
              driversRes.reload(),
              sosRes.reload(),
              selectedDetail.reload()
            ])
          }
        >
          Làm mới
        </button>
      </div>
      <Feedback
        loading={rentalsRes.loading}
        error={error || rentalsRes.error || driversRes.error || sosRes.error || selectedDetail.error}
      />
      {notice && (
        <p role="status" className="inline-success">
          {notice}
        </p>
      )}
      <div className="filter-bar">
        {(["ALL", "ACTIVE", "WAITING", "ALERT"] as const).map((k, i) => (
          <button
            key={k}
            className={statusFilter === k ? "primary-button" : "secondary-button"}
            aria-pressed={statusFilter === k}
            disabled={busy}
            onClick={() => {
              setStatusFilter(k);
              setSelectedRentalId("");
              setAssignDriverId("");
              setError("");
              setNotice("");
            }}
          >
            {["Tất cả", "Chưa kết thúc", "Chờ tài xế", "Quá hạn hoặc tranh chấp"][i]}
          </button>
        ))}
      </div>
      <p className="muted-copy">
        Hiển thị {filteredRentals.length} đơn phù hợp trong {allRentals.length} đơn gần nhất. Có{" "}
        {sosAlerts.filter((a) => a.status !== "RESOLVED").length} cảnh báo chưa xử lý xong trong 10 cảnh báo
        mới nhất.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="max-h-96 overflow-auto space-y-2">
          {filteredRentals.map((r) => (
            <button
              key={r.id}
              type="button"
              disabled={busy}
              className={
                "w-full text-left rounded-xl border p-4 " +
                (current?.id === r.id ? "bg-surface-container border-primary" : "border-outline-variant")
              }
              onClick={() => {
                setSelectedRentalId(r.id);
                setAssignDriverId("");
                setError("");
                setNotice("");
              }}
            >
              <strong>
                {r.bookingCode} · {rentalVehicleTitle(r)}
              </strong>
              <br />
              {labels[r.status]} · {labels[r.rentalMode]}
              <br />
              {new Date(r.pickupAt).toLocaleString("vi-VN")}
            </button>
          ))}
        </div>
        {current ? (
          <div className="space-y-3 rounded-xl bg-surface-container-low p-5">
            <h3 className="font-bold">
              {current.bookingCode} · {rentalVehiclePlate(current)}
            </h3>
            <p>Khách thuê: {current.customer?.fullName}</p>
            <p>Nhận xe: {current.pickupAddress}</p>
            <p>
              Trả xe: {current.returnAddress} · {new Date(current.returnAt).toLocaleString("vi-VN")}
            </p>
            <p>
              Tài xế:{" "}
              {driver?.user.fullName ??
                (current.rentalMode === "SELF_DRIVE" ? "Khách tự lái" : "Chưa phân công")}
            </p>
            {location && !terminal(current.status) ? (
              <p>
                Vị trí tài xế lúc {new Date(location.updatedAt).toLocaleString("vi-VN")}: {location.lat},{" "}
                {location.lng}
              </p>
            ) : (
              <p>Chưa có vị trí tài xế cho đơn này.</p>
            )}
            {sosAlerts
              .filter((a) => a.rentalId === current.id)
              .map((a) => (
                <p key={a.id}>
                  Cảnh báo: {a.message} · {labels[a.status]}
                </p>
              ))}
            {assignable && canManageRentals && (
              <>
                <select
                  className="select-control w-full"
                  aria-label="Chọn tài xế điều phối"
                  value={assignDriverId}
                  disabled={busy}
                  onChange={(e) => setAssignDriverId(e.target.value)}
                >
                  <option value="">Chọn tài xế</option>
                  {allDrivers.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.user.fullName} · {labels[v.onlineStatus]}
                    </option>
                  ))}
                </select>
                <button
                  className="primary-button"
                  disabled={busy || !assignDriverId || assignDriverId === current.driverId}
                  onClick={() => void assignDriver()}
                >
                  Phân công tài xế
                </button>
              </>
            )}
          </div>
        ) : (
          !rentalsRes.loading && <p>Không có đơn phù hợp.</p>
        )}
      </div>
    </section>
  );
}

export function AdminDisputeArbitrationView({ canManageRentals }: { canManageRentals: boolean }) {
  const list = useResource<Page<RentalBooking>>("/admin/rentals?status=DISPUTED&limit=100");
  const [id, select] = useState("");
  const [notice, setNotice] = useState("");
  const selected = list.data?.items.find((r) => r.id === id) ?? list.data?.items[0];
  const resource = useResource<RentalBooking>(selected ? "/admin/rentals/" + selected.id : null);
  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <h2>Đơn có tranh chấp</h2>
        <button
          className="secondary-button"
          onClick={() => void Promise.all([list.reload(), resource.reload()])}
        >
          Làm mới
        </button>
      </div>
      <Feedback loading={list.loading || resource.loading} error={list.error || resource.error} />
      {notice && (
        <p role="status" className="inline-success">
          {notice}
        </p>
      )}
      {selected ? (
        <>
          <select
            className="select-control"
            aria-label="Chọn đơn tranh chấp"
            value={selected.id}
            onChange={(e) => {
              select(e.target.value);
              setNotice("");
            }}
          >
            {list.data?.items.map((r) => (
              <option key={r.id} value={r.id}>
                {r.bookingCode} · {rentalVehicleTitle(r)}
              </option>
            ))}
          </select>
          {resource.data?.id === selected.id && (
            <DisputeForm
              key={selected.id}
              rental={resource.data}
              canManage={canManageRentals}
              done={() => {
                setNotice("Đã xử lý tranh chấp đơn " + selected.bookingCode + ".");
                select("");
                void list.reload();
              }}
            />
          )}
        </>
      ) : (
        !list.loading && <p>Không có đơn đang tranh chấp.</p>
      )}
    </section>
  );
}

export function DisputeForm({
  rental,
  canManage,
  done
}: {
  rental: RentalBooking;
  canManage: boolean;
  done: () => void;
}) {
  const history = useResource<CaseHistory>("/rentals/" + rental.id + "/dispute");
  const [version, reviewVersion] = useState(-1);
  const [responsibility, assign] = useState("");
  const [missing, explain] = useState("");
  const [amounts, adjust] = useState<Record<string, string>>({});
  const [decisions, set] = useState<Record<string, string>>({});
  const [note, write] = useState("");
  const [busy, run] = useState(false);
  const [confirm, show] = useState(false);
  const [error, fail] = useState("");
  const charges = (rental.extraCharges ?? []).filter((c) => c.status === "DISPUTED");
  const other = (rental.extraCharges ?? []).filter((c) =>
    ["PROPOSED", "CONFIRMED", "RESOLVED"].includes(c.status)
  );
  const original = charges.reduce((sum, c) => sum + Number(c.amount), 0);
  const due = charges.reduce(
    (sum, c) =>
      sum +
      (decisions[c.id] === "CONFIRMED"
        ? Number(c.amount)
        : decisions[c.id] === "RESOLVED"
          ? Number(amounts[c.id] || 0)
          : 0),
    0
  );
  const total = due + other.reduce((sum, c) => sum + Number(c.amount), 0);
  const held = Number(rental.depositHeldAmount || 0);
  const absent = [...(rental.ownerId ? ["OWNER"] : []), ...(rental.driverId ? ["DRIVER"] : [])].filter(
    (role) => !history.data?.events.some((e) => e.role === role)
  );
  const mismatch =
    original > 0 &&
    !!responsibility &&
    (responsibility === "SHARED"
      ? due <= 0 || due >= original
      : responsibility === "CUSTOMER"
        ? due <= 0
        : due !== 0);
  const invalid = charges.some(
    (c) =>
      !decisions[c.id] ||
      (decisions[c.id] === "RESOLVED" &&
        (!Number.isSafeInteger(Number(amounts[c.id])) ||
          Number(amounts[c.id]) <= 0 ||
          Number(amounts[c.id]) >= Number(c.amount)))
  );
  const preview = (
    <div className="rounded-xl p-3 bg-slate-100 text-slate-900 text-sm space-y-1">
      <p>Phần khách chịu trong tranh chấp · {money(due)}</p>
      <p>Tổng phí phát sinh · {money(total)}</p>
      <p>Khấu trừ cọc · {money(Math.min(total, held))}</p>
      <strong>
        {rental.paymentMethod === "VIETQR" ? "Cần duyệt hoàn vào ví" : "Cọc trả lại"} ·{" "}
        {money(Math.max(0, held - total))}
      </strong>
      {total > held && <p>Phí vượt cọc · {money(total - held)}</p>}
    </div>
  );
  async function resolve() {
    run(true);
    fail("");
    try {
      await mutate("/admin/rentals/" + rental.id + "/resolve-dispute", {
        version,
        responsibility,
        cashReceived: rental.paymentMethod === "CASH",
        missingResponseReason: absent.length ? missing.trim() : undefined,
        note: note.trim(),
        resolutions: charges.map((c) => ({
          chargeId: c.id,
          status: decisions[c.id],
          adjustedAmount: decisions[c.id] === "RESOLVED" ? Number(amounts[c.id]) : undefined
        }))
      });
      done();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      show(false);
      run(false);
    }
  }
  return (
    <div className="space-y-4">
      <h3 className="font-bold">
        {rental.bookingCode} · {rental.customer?.fullName} · {rentalVehiclePlate(rental)}
      </h3>
      <p>Tiền cọc đang giữ: {money(rental.depositHeldAmount)}</p>
      {rental.inspections?.length ? (
        rental.inspections.map((i) => (
          <div key={i.id}>
            <strong>{i.type === "CHECK_IN" ? "Khi nhận xe" : "Khi trả xe"}</strong> · {i.odometerKm} km ·
            Nhiên liệu {i.fuelLevelPct}% · {i.conditionNotes}
            {i.photos?.map((p) => (
              <EvidencePhoto key={p.id} rentalId={rental.id} photoId={p.id} label="Ảnh biên bản" />
            ))}
          </div>
        ))
      ) : (
        <p>Chưa có biên bản giao nhận xe.</p>
      )}
      <h4 className="font-bold">Diễn biến tranh chấp</h4>
      <Feedback loading={history.loading} error={history.error} />
      {history.data && <Timeline data={history.data} id={rental.id} />}
      <button className="underline" type="button" onClick={() => void history.reload()}>
        Tải lại bằng chứng
      </button>
      {other.map((c) => (
        <p key={c.id}>
          Ngoài tranh chấp · {c.description} · {money(c.amount)}
        </p>
      ))}
      {charges.map((c) => (
        <div
          className="p-4 rounded-xl bg-surface-container-low flex flex-wrap justify-between gap-3"
          key={c.id}
        >
          <div>
            <strong>
              {labels[c.category]} · {money(c.amount)}
            </strong>
            <p>{c.description}</p>
          </div>
          {canManage && (
            <select
              className="select-control"
              aria-label={"Cách xử lý " + labels[c.category]}
              value={decisions[c.id] ?? ""}
              onChange={(e) => set({ ...decisions, [c.id]: e.target.value })}
            >
              <option value="">Chọn cách xử lý</option>
              <option value="CONFIRMED">Chấp nhận khoản phí</option>
              <option value="RESOLVED">Giảm một phần</option>
              <option value="WAIVED">Miễn khoản phí</option>
            </select>
          )}
        </div>
      ))}
      {charges
        .filter((c) => decisions[c.id] === "RESOLVED")
        .map((c) => (
          <label className="block" key={c.id}>
            Khách phải trả cho {c.description} (đồng)
            <input
              className="block w-full rounded-xl border p-3"
              type="number"
              min={1}
              max={Number(c.amount) - 1}
              value={amounts[c.id] ?? ""}
              onChange={(e) => adjust({ ...amounts, [c.id]: e.target.value })}
            />
          </label>
        ))}
      {canManage && (
        <>
          <label className="block">
            Bên chịu trách nhiệm
            <select
              className="select-control"
              value={responsibility}
              onChange={(e) => assign(e.target.value)}
            >
              <option value="">Chọn kết luận</option>
              {Object.entries(parties)
                .filter(
                  ([role]) =>
                    role !== "ADMIN" &&
                    (role !== "DRIVER" || rental.driverId) &&
                    (role !== "OWNER" || rental.ownerId)
                )
                .map(([role, name]) => (
                  <option value={role} key={role}>
                    {name}
                  </option>
                ))}
            </select>
          </label>
          {!!absent.length && (
            <label className="block">
              Chưa có phản hồi từ {absent.map((r) => parties[r]).join(", ")}. Hãy chờ hoặc ghi lý do tiếp tục
              xử lý (ít nhất 5 ký tự).
              <textarea
                className="block w-full rounded-xl border p-3"
                maxLength={500}
                value={missing}
                onChange={(e) => explain(e.target.value)}
              />
            </label>
          )}
          {mismatch && (
            <p role="alert">
              Nếu cùng chịu trách nhiệm, khách chỉ trả một phần. Nếu khách không có lỗi, hãy miễn toàn bộ phí
              tranh chấp.
            </p>
          )}
          {preview}
        </>
      )}
      <Feedback error={error} />
      {canManage && (
        <>
          <label>
            Lý do xử lý
            <textarea
              className="block w-full border rounded-xl p-3"
              maxLength={500}
              value={note}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <button
            className="primary-button"
            disabled={
              busy ||
              note.trim().length < 3 ||
              invalid ||
              mismatch ||
              !responsibility ||
              (!!absent.length && missing.trim().length < 5) ||
              !history.data ||
              !!history.error ||
              history.loading
            }
            onClick={() => {
              reviewVersion(history.data!.version);
              show(true);
            }}
          >
            Xem lại quyết định
          </button>
        </>
      )}
      <button className="secondary-button" onClick={() => window.print()}>
        In hồ sơ
      </button>
      {confirm && (
        <Modal
          title="Xác nhận xử lý tranh chấp"
          close={() => {
            if (!busy) show(false);
          }}
        >
          <p>
            Đơn {rental.bookingCode} · Phí chấp nhận {money(total)}
          </p>
          <p>
            {parties[responsibility]} · {note}
          </p>
          {preview}
          {version !== history.data?.version && (
            <p role="alert">Hồ sơ có phản hồi mới. Hãy đóng và xem lại.</p>
          )}
          <button
            className="primary-button"
            disabled={busy || version !== history.data?.version}
            onClick={() => void resolve()}
          >
            {rental.paymentMethod === "CASH"
              ? "Đã thu đủ " +
                money(Number(rental.estimatedRentalTotal) + total) +
                " tiền mặt, xác nhận xử lý"
              : "Xác nhận xử lý"}
          </button>
        </Modal>
      )}
    </div>
  );
}
