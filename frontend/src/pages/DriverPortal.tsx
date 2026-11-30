import { useState, type FormEvent } from "react";
import {
  CarFront,
  Check,
  FileCheck,
  Home,
  MapPin,
  Navigation,
  Power,
  ShieldAlert,
  Wallet
} from "lucide-react";
import { DriverAssets } from "../components/DriverAssets";
import { DriverHomeView } from "../components/DriverHomeView";
import { Feedback, RentalDetails } from "../components/LiveUI";
import { MapCanvas } from "../components/MapCanvas";
import { StatusBadge, statusTone } from "../components/StatusBadge";
import { mutate } from "../services/api";
import { useResource } from "../services/live";
import { date, labels, money, type Driver, type DriverWallet, type RentalBooking } from "../types";

type Tab = "home" | "assignments" | "assets" | "wallet";

export function DriverPortal() {
  const [tab, setTab] = useState<Tab>("home");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedId, setSelectedId] = useState("");

  const profile = useResource<Driver>("/drivers/me");
  const assignments = useResource<RentalBooking[]>("/drivers/me/assignments");
  const rentals = useResource<RentalBooking[]>("/rentals?as=driver");
  const wallet = useResource<DriverWallet>("/drivers/me/wallet");

  const active = assignments.data?.find((r) => r.id === selectedId) ?? assignments.data?.[0] ?? null;
  const driverLocation = profile.data?.location
    ? { lat: Number(profile.data.location.lat), lng: Number(profile.data.location.lng) }
    : null;

  async function run(action: () => Promise<unknown>, msg: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await Promise.all([profile.reload(), assignments.reload(), rentals.reload(), wallet.reload()]);
      setNotice(msg);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleOnline() {
    const isOnline = profile.data?.onlineStatus === "ONLINE";
    await run(
      () => mutate(`/drivers/me/${isOnline ? "offline" : "online"}`),
      isOnline ? "Đã chuyển sang Offline." : "Đã bật trạng thái Sẵn sàng phục vụ."
    );
  }

  async function sendGps() {
    const pos = await new Promise<{ lat: number; lng: number }>((resolve) => {
      if (!navigator.geolocation) return resolve({ lat: 10.7769, lng: 106.7009 });
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => resolve({ lat: 10.7769, lng: 106.7009 }),
        { timeout: 6000 }
      );
    });
    await run(() => mutate("/drivers/me/location", pos), "Đã cập nhật tọa độ GPS hiện tại.");
  }

  async function submitCheckIn(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(
      () =>
        mutate(`/drivers/rentals/${rentalId}/check-in`, {
          odometerKm: Number(f.get("odometerKm")),
          fuelLevelPct: Number(f.get("fuelLevelPct")),
          conditionNotes: String(f.get("conditionNotes") || ""),
          ...(f.get("pin") ? { pin: String(f.get("pin")) } : {}),
          photos: []
        }),
      "Tài xế đã hoàn tất Check-in bàn giao."
    );
  }

  async function submitCheckOut(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(
      () =>
        mutate(`/drivers/rentals/${rentalId}/check-out`, {
          odometerKm: Number(f.get("odometerKm")),
          fuelLevelPct: Number(f.get("fuelLevelPct")),
          conditionNotes: String(f.get("conditionNotes") || ""),
          extraCharges: []
        }),
      "Đã hoàn tất Check-out chuyến thuê!"
    );
  }

  async function requestWithdrawal(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(
      () =>
        mutate("/drivers/me/withdrawals", {
          amount: Number(f.get("amount")),
          bankCode: String(f.get("bankCode")),
          accountNumber: String(f.get("accountNumber")),
          accountName: String(f.get("accountName"))
        }),
      "Đã gửi yêu cầu rút tiền tài xế."
    ).then(() => form.reset());
  }

  return (
    <div className="portal-container">
      <header className="surface-card" style={{ display: "grid", gap: 14 }}>
        <div className="workspace-topbar">
          <div className="panel-heading">
            <span className="eyebrow">Cổng Tài xế · Thuê xe có tài xế & Giao nhận</span>
            <h1>{profile.data?.user.fullName ?? "Tài xế GoRent"}</h1>
            {profile.data && (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8 }}>
                <StatusBadge tone={statusTone(profile.data.onlineStatus)}>
                  {labels[profile.data.onlineStatus] ?? profile.data.onlineStatus}
                </StatusBadge>
                <span className="spec-chip">
                  {labels[profile.data.employmentType] ?? profile.data.employmentType}
                </span>
                <span className="spec-chip">Bằng {profile.data.licenseClass ?? "B2"}</span>
                <span className="spec-chip">★ {Number(profile.data.ratingAvg).toFixed(1)}</span>
              </div>
            )}
          </div>

          {profile.data && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
              <button
                type="button"
                className={profile.data.onlineStatus === "ONLINE" ? "secondary-button" : "primary-button"}
                disabled={busy}
                onClick={() => void toggleOnline()}
              >
                <Power size={16} /> {profile.data.onlineStatus === "ONLINE" ? "Nghỉ" : "Trực tuyến"}
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => void sendGps()}
              >
                <MapPin size={16} /> Cập nhật GPS
              </button>
            </div>
          )}
        </div>

        <nav className="live-tabs" aria-label="Cổng tài xế">
          <button type="button" className={tab === "home" ? "active" : ""} onClick={() => setTab("home")}>
            <Home size={15} /> Trang chủ
          </button>
          <button
            type="button"
            className={tab === "assignments" ? "active" : ""}
            onClick={() => setTab("assignments")}
          >
            <CarFront size={15} /> Lịch điều phối ({assignments.data?.length ?? 0})
          </button>
          <button type="button" className={tab === "assets" ? "active" : ""} onClick={() => setTab("assets")}>
            <FileCheck size={15} /> Giấy tờ & Bằng lái
          </button>
          <button type="button" className={tab === "wallet" ? "active" : ""} onClick={() => setTab("wallet")}>
            <Wallet size={15} /> Ví & Thu nhập
          </button>
        </nav>
      </header>

      {notice && <p className="inline-success">{notice}</p>}
      <Feedback
        error={error || profile.error || assignments.error}
        loading={assignments.loading && !assignments.data}
      />

      {tab === "home" && (
        <DriverHomeView
          onGoToAssignments={() => setTab("assignments")}
          onGoToAssets={() => setTab("assets")}
          isOnline={profile.data?.onlineStatus === "ONLINE"}
          onToggleOnline={() => void toggleOnline()}
          assignmentCount={assignments.data?.length ?? 0}
        />
      )}

      {tab === "assignments" && (
        <div className="workspace-split">
          <section className="surface-card" style={{ display: "grid", gap: 16 }}>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 750, marginBottom: 10 }}>
                Nhiệm vụ đang chờ & thực hiện ({assignments.data?.length ?? 0})
              </h2>
              <div className="history-list">
                {assignments.data?.map((r) => (
                  <button
                    type="button"
                    key={r.id}
                    className={`history-row ${active?.id === r.id ? "active" : ""}`}
                    onClick={() => setSelectedId(r.id)}
                  >
                    <div className="history-row-top">
                      <strong className="mono">{r.bookingCode}</strong>
                      <StatusBadge tone={statusTone(r.status)}>{labels[r.status] ?? r.status}</StatusBadge>
                    </div>
                    <span>
                      {r.vehicle.brand} {r.vehicle.model} ({r.vehicle.plateNumber}) · {labels[r.rentalMode]}
                    </span>
                    <small>
                      Khách: {r.customer.fullName} · {date(r.pickupAt)} → {date(r.returnAt)}
                    </small>
                  </button>
                ))}
                {!assignments.data?.length && (
                  <p className="empty-copy">
                    Hiện chưa có lịch điều phối mới. Bật Trực tuyến để nhận nhiệm vụ.
                  </p>
                )}
              </div>
            </div>

            <div>
              <h2 style={{ fontSize: 16, fontWeight: 750, marginBottom: 10 }}>
                Lịch sử chuyến đã phục vụ ({rentals.data?.length ?? 0})
              </h2>
              <div className="history-list">
                {rentals.data?.slice(0, 8).map((r) => (
                  <div className="history-row" key={r.id}>
                    <div className="history-row-top">
                      <strong className="mono">{r.bookingCode}</strong>
                      <StatusBadge tone={statusTone(r.status)}>{labels[r.status] ?? r.status}</StatusBadge>
                    </div>
                    <span>
                      Thu nhập ròng tài xế: <strong className="tabular">{money(r.driverNetAmount)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="surface-card" style={{ display: "grid", gap: 16 }}>
            <div
              style={{ height: 240, borderRadius: 12, overflow: "hidden", border: "1px solid var(--line)" }}
            >
              <MapCanvas
                pickup={
                  active
                    ? {
                        address: active.pickupAddress,
                        lat: Number(active.pickupLat),
                        lng: Number(active.pickupLng)
                      }
                    : null
                }
                delivery={
                  active && active.pickupMethod === "DELIVERY"
                    ? {
                        address: active.returnAddress,
                        lat: Number(active.returnLat),
                        lng: Number(active.returnLng)
                      }
                    : null
                }
                driver={driverLocation}
              />
            </div>

            {active ? (
              <>
                <RentalDetails rental={active} />

                {["CONFIRMED", "DRIVER_ASSIGNED"].includes(active.status) && (
                  <div className="dual-actions">
                    <button
                      type="button"
                      className="primary-button"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => mutate(`/drivers/rentals/${active.id}/accept`),
                          "Đã nhận lịch phục vụ."
                        )
                      }
                    >
                      <Check size={16} /> Nhận lịch chạy xe
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => mutate(`/drivers/rentals/${active.id}/heading`),
                          "Đang di chuyển đến điểm giao xe."
                        )
                      }
                    >
                      <Navigation size={16} /> Đang đến điểm đón
                    </button>
                  </div>
                )}

                {["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(active.status) && (
                  <form
                    className="live-form surface-card"
                    style={{ background: "var(--surface-subtle)", margin: 0 }}
                    onSubmit={(e) => void submitCheckIn(e, active.id)}
                  >
                    <h2 style={{ fontSize: 16, fontWeight: 750 }}>Check-in bắt đầu phục vụ</h2>
                    <div className="coordinate-fields">
                      <label>
                        ODO nhận xe (km)
                        <input name="odometerKm" type="number" defaultValue={5000} required min={0} />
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
                      <label>
                        PIN 4 số của khách
                        <input name="pin" maxLength={4} placeholder="PIN 4 số (nếu khách cung cấp)" />
                      </label>
                      <label>
                        Ghi chú tình trạng xe
                        <input name="conditionNotes" placeholder="Tình trạng xe ban đầu..." />
                      </label>
                    </div>
                    <button className="primary-button" disabled={busy}>
                      Xác nhận Check-in
                    </button>
                  </form>
                )}

                {["IN_RENTAL", "OVERDUE"].includes(active.status) && (
                  <form
                    className="live-form surface-card"
                    style={{ background: "var(--surface-subtle)", margin: 0 }}
                    onSubmit={(e) => void submitCheckOut(e, active.id)}
                  >
                    <h2 style={{ fontSize: 16, fontWeight: 750 }}>Check-out kết thúc chuyến thuê</h2>
                    <div className="coordinate-fields">
                      <label>
                        ODO trả xe (km)
                        <input name="odometerKm" type="number" defaultValue={5120} required min={0} />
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
                    <label>
                      Ghi chú bàn giao xe về bãi
                      <input name="conditionNotes" placeholder="Ghi chú khi bàn giao xe về bãi..." />
                    </label>
                    <button className="primary-button" disabled={busy}>
                      Hoàn tất Check-out
                    </button>
                  </form>
                )}
              </>
            ) : (
              <p className="empty-copy">
                Chọn lịch điều phối bên trái để theo dõi bản đồ và Check-in/Check-out.
              </p>
            )}
          </section>
        </div>
      )}

      {tab === "assets" && <DriverAssets />}

      {tab === "wallet" && wallet.data && (
        <div style={{ display: "grid", gap: 18 }}>
          <section
            className="metric-grid"
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}
          >
            <article className="metric-card hero-kpi">
              <div className="metric-card-top">
                <span>Số dư khả dụng</span>
                <span className="metric-icon metric-green">
                  <Wallet size={17} />
                </span>
              </div>
              <strong>{money(wallet.data.availableBalance)}</strong>
              <small>Sẵn sàng rút về tài khoản ngân hàng</small>
            </article>
            <article className="metric-card liability-kpi">
              <div className="metric-card-top">
                <span>Chờ quyết toán</span>
                <span className="metric-icon metric-amber">
                  <CarFront size={17} />
                </span>
              </div>
              <strong>{money(wallet.data.pendingSettlement)}</strong>
              <small>Thu nhập các chuyến đang thực hiện</small>
            </article>
            <article className="metric-card cost-kpi">
              <div className="metric-card-top">
                <span>Tiền mặt phải nộp sàn</span>
                <span className="metric-icon metric-coral">
                  <ShieldAlert size={17} />
                </span>
              </div>
              <strong>{money(wallet.data.platformReceivable)}</strong>
              <small>Khoản thu hộ tiền mặt từ khách hàng</small>
            </article>
          </section>

          <div className="workspace-split">
            <section className="surface-card">
              <form className="live-form" onSubmit={requestWithdrawal} style={{ margin: 0 }}>
                <h2 style={{ fontSize: 18, fontWeight: 750 }}>Rút tiền thu nhập tài xế</h2>
                <label>
                  Số tiền (đ)
                  <input
                    name="amount"
                    type="number"
                    min={50000}
                    step={10000}
                    required
                    placeholder="Tối thiểu 50.000đ"
                  />
                </label>
                <div className="coordinate-fields">
                  <label>
                    Ngân hàng
                    <input name="bankCode" required placeholder="VCB / TCB / MB" />
                  </label>
                  <label>
                    Số tài khoản
                    <input name="accountNumber" required placeholder="0123456789" />
                  </label>
                </div>
                <label>
                  Tên chủ tài khoản
                  <input name="accountName" required placeholder="LE VAN TAI XE" />
                </label>
                <button className="primary-button" disabled={busy}>
                  Gửi yêu cầu rút tiền
                </button>
              </form>
            </section>

            <section className="surface-card" style={{ display: "grid", gap: 12 }}>
              <h2 style={{ fontSize: 17, fontWeight: 750 }}>Lịch sử giao dịch thu nhập</h2>
              <div className="history-list">
                {wallet.data.transactions.slice(0, 10).map((tx) => (
                  <div className="history-row" key={tx.id}>
                    <div className="history-row-top">
                      <strong>{labels[tx.type] ?? tx.type}</strong>
                      <strong className="tabular">{money(tx.amount)}</strong>
                    </div>
                    <span>{tx.description}</span>
                    <small>{date(tx.createdAt)}</small>
                  </div>
                ))}
                {!wallet.data.transactions.length && (
                  <p className="empty-copy">Chưa có giao dịch thu nhập.</p>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
