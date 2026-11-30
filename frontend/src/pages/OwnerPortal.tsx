import { useState, type FormEvent } from "react";
import {
  Building2,
  CalendarX,
  Car,
  Check,
  Edit3,
  FileText,
  Home,
  Plus,
  ShieldCheck,
  Trash2,
  Wallet,
  X
} from "lucide-react";
import { ConfirmReasonModal, Feedback, Modal, RentalDetails } from "../components/LiveUI";
import { OwnerHomeView } from "../components/OwnerHomeView";
import { StatusBadge, statusTone } from "../components/StatusBadge";
import { VehicleThumbnail } from "../components/VehicleVisual";
import { mutate } from "../services/api";
import { useResource } from "../services/live";
import {
  date,
  labels,
  money,
  terminal,
  type OwnerProfile,
  type OwnerWallet,
  type RentalBooking,
  type Vehicle,
  type VehicleAvailabilityBlock,
  type VehicleType
} from "../types";

type Tab = "home" | "rentals" | "vehicles" | "wallet";

type ExtraDraft = { category: string; amount: string; description: string };

export function OwnerPortal() {
  const [tab, setTab] = useState<Tab>("home");
  const [rentalFilter, setRentalFilter] = useState<"ALL" | "PENDING" | "ACTIVE" | "DISPUTED" | "COMPLETED">(
    "ALL"
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedRentalId, setSelectedRentalId] = useState<string>("");
  const [selectedVehicleForBlocks, setSelectedVehicleForBlocks] = useState<string>("");
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [rejectingRentalId, setRejectingRentalId] = useState<string | null>(null);
  const [extraDrafts, setExtraDrafts] = useState<ExtraDraft[]>([
    { category: "CLEANING_FEE", amount: "", description: "" }
  ]);

  const profile = useResource<OwnerProfile>("/owners/me");
  const vehicles = useResource<Vehicle[]>("/owners/me/vehicles");
  const rentals = useResource<RentalBooking[]>("/rentals?as=owner");
  const wallet = useResource<OwnerWallet>("/owners/me/wallet");
  const vehicleTypes = useResource<VehicleType[]>("/vehicle-types");
  const blocks = useResource<VehicleAvailabilityBlock[]>(
    selectedVehicleForBlocks ? `/owners/me/vehicles/${selectedVehicleForBlocks}/blocks` : null
  );

  const filteredRentals = (rentals.data ?? []).filter((r) => {
    if (rentalFilter === "PENDING") return r.status === "PENDING_CONFIRMATION";
    if (rentalFilter === "ACTIVE") return !terminal(r.status) && r.status !== "PENDING_CONFIRMATION";
    if (rentalFilter === "DISPUTED") return r.status === "DISPUTED";
    if (rentalFilter === "COMPLETED") return r.status === "COMPLETED";
    return true;
  });

  const selectedRental =
    filteredRentals.find((r) => r.id === selectedRentalId) ?? filteredRentals[0] ?? rentals.data?.[0] ?? null;

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await Promise.all([
        profile.reload(),
        vehicles.reload(),
        rentals.reload(),
        wallet.reload(),
        blocks.reload()
      ]);
      setNotice(success);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addVehicle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(
      () =>
        mutate("/owners/me/vehicles", {
          vehicleTypeId: String(f.get("vehicleTypeId")),
          plateNumber: String(f.get("plateNumber")),
          brand: String(f.get("brand")),
          model: String(f.get("model")),
          year: Number(f.get("year") || 2024),
          transmission: String(f.get("transmission") || "AUTO"),
          fuelType: String(f.get("fuelType") || "GASOLINE"),
          seats: Number(f.get("seats") || 5),
          supportedModes: String(f.get("supportedModes") || "BOTH"),
          supportsDelivery: f.get("supportsDelivery") === "on",
          hourlyRate: Number(f.get("hourlyRate")),
          dailyRate: Number(f.get("dailyRate")),
          securityDepositAmount: Number(f.get("securityDepositAmount")),
          pickupAddress: String(f.get("pickupAddress")),
          pickupLat: 10.7769,
          pickupLng: 106.7009
        }),
      "Đã gửi xe đối tác mới, chờ quản trị viên duyệt."
    ).then(() => form.reset());
  }

  async function updateVehicle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingVehicle) return;
    const f = new FormData(e.currentTarget);
    await run(
      () =>
        mutate(
          `/owners/me/vehicles/${editingVehicle.id}`,
          {
            hourlyRate: Number(f.get("hourlyRate")),
            dailyRate: Number(f.get("dailyRate")),
            securityDepositAmount: Number(f.get("securityDepositAmount")),
            supportedModes: String(f.get("supportedModes")),
            supportsDelivery: f.get("supportsDelivery") === "on",
            isActive: f.get("isActive") === "on",
            pickupAddress: String(f.get("pickupAddress"))
          },
          "PATCH"
        ),
      "Đã cập nhật thông số & bảng giá xe."
    );
    setEditingVehicle(null);
  }

  async function addBlock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedVehicleForBlocks) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(
      () =>
        mutate(`/owners/me/vehicles/${selectedVehicleForBlocks}/blocks`, {
          startAt: new Date(String(f.get("startAt"))).toISOString(),
          endAt: new Date(String(f.get("endAt"))).toISOString(),
          reason: String(f.get("reason") || "OWNER_USE"),
          note: String(f.get("note") || "")
        }),
      "Đã khóa lịch xe."
    ).then(() => form.reset());
  }

  async function handleCheckIn(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(
      () =>
        mutate(`/owners/rentals/${rentalId}/check-in`, {
          odometerKm: Number(f.get("odometerKm")),
          fuelLevelPct: Number(f.get("fuelLevelPct")),
          conditionNotes: String(f.get("conditionNotes") || ""),
          ...(f.get("pin") ? { pin: String(f.get("pin")) } : {}),
          photos: []
        }),
      "Đã lập biên bản Check-in bàn giao xe!"
    );
  }

  async function handleCheckOut(e: FormEvent<HTMLFormElement>, rentalId: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const extraCharges = extraDrafts
      .filter((item) => Number(item.amount) > 0)
      .map((item) => ({
        category: item.category,
        description: item.description.trim() || labels[item.category] || item.category,
        quantity: 1,
        unitPrice: Number(item.amount),
        taxable: item.category !== "TOLL_AND_FINE",
        beneficiary: "OWNER"
      }));

    await run(
      () =>
        mutate(`/owners/rentals/${rentalId}/check-out`, {
          odometerKm: Number(f.get("odometerKm")),
          fuelLevelPct: Number(f.get("fuelLevelPct")),
          conditionNotes: String(f.get("conditionNotes") || ""),
          extraCharges
        }),
      "Đã lập biên bản Check-out & gửi khách xác nhận."
    );
    setExtraDrafts([{ category: "CLEANING_FEE", amount: "", description: "" }]);
  }

  async function withdraw(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(
      () =>
        mutate("/owners/me/withdrawals", {
          amount: Number(f.get("amount")),
          bankCode: String(f.get("bankCode")),
          accountNumber: String(f.get("accountNumber")),
          accountName: String(f.get("accountName"))
        }),
      "Đã gửi yêu cầu rút tiền."
    ).then(() => form.reset());
  }

  const blockVehicle = vehicles.data?.find((v) => v.id === selectedVehicleForBlocks);

  return (
    <div className="portal-container">
      <header className="workspace-topbar">
        <div className="panel-heading">
          <span className="eyebrow">Cổng Chủ xe Đối tác · Mô hình P2P</span>
          <h1>{profile.data?.businessName ?? profile.data?.user?.fullName ?? "Chủ xe GoRent"}</h1>
          {profile.data && (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8 }}>
              <StatusBadge tone={statusTone(profile.data.verificationStatus)}>
                {labels[profile.data.verificationStatus] ?? profile.data.verificationStatus}
              </StatusBadge>
              <span className="spec-chip">
                Thuế: {labels[profile.data.taxProfileType] ?? profile.data.taxProfileType}
              </span>
              <span className="spec-chip">★ {Number(profile.data.ratingAvg).toFixed(1)}</span>
              <span className="spec-chip">{vehicles.data?.length ?? 0} xe đăng ký</span>
            </div>
          )}
        </div>

        <nav className="live-tabs" aria-label="Cổng chủ xe">
          {(
            [
              ["home", "Trang chủ", Home],
              ["rentals", `Đơn thuê (${rentals.data?.length ?? 0})`, Building2],
              ["vehicles", `Đội xe (${vehicles.data?.length ?? 0})`, Car],
              ["wallet", "Ví & Thuế", Wallet]
            ] as const
          ).map(([id, label, Icon]) => (
            <button key={id} type="button" className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </nav>
      </header>

      {notice && <p className="inline-success">{notice}</p>}
      <Feedback error={error || profile.error || rentals.error} loading={rentals.loading && !rentals.data} />

      {tab === "home" && (
        <OwnerHomeView
          onGoToVehicles={() => setTab("vehicles")}
          onGoToRentals={() => setTab("rentals")}
          vehicleCount={vehicles.data?.length ?? 0}
          rentalCount={rentals.data?.length ?? 0}
        />
      )}

      {tab === "rentals" && (
        <div className="workspace-split">
          <section className="surface-card" style={{ display: "grid", gap: 12 }}>
            <div className="filter-pills">
              {(
                [
                  ["ALL", "Tất cả"],
                  ["PENDING", "Chờ duyệt"],
                  ["ACTIVE", "Đang chạy"],
                  ["DISPUTED", "Tranh chấp"],
                  ["COMPLETED", "Hoàn tất"]
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`filter-chip ${rentalFilter === key ? "active" : ""}`}
                  onClick={() => setRentalFilter(key)}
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
                  className={`history-row ${selectedRental?.id === r.id ? "active" : ""}`}
                  onClick={() => setSelectedRentalId(r.id)}
                >
                  <div className="history-row-top">
                    <strong className="mono">{r.bookingCode}</strong>
                    <StatusBadge tone={statusTone(r.status)}>{labels[r.status] ?? r.status}</StatusBadge>
                  </div>
                  <span>
                    {r.vehicle.plateNumber} · Khách: {r.customer.fullName}
                  </span>
                  <div className="history-row-top">
                    <small>
                      {date(r.pickupAt)} → {date(r.returnAt)}
                    </small>
                    <strong className="tabular">{money(r.finalTotal ?? r.estimatedRentalTotal)}</strong>
                  </div>
                </button>
              ))}
              {!filteredRentals.length && <p className="empty-copy">Chưa có đơn thuê nào trong mục này.</p>}
            </div>
          </section>

          <section className="surface-card" style={{ display: "grid", gap: 16 }}>
            {selectedRental ? (
              <>
                <RentalDetails rental={selectedRental} />

                {selectedRental.status === "COMPLETED" && (
                  <div className="booking-total">
                    <div>
                      <span>Hoa hồng sàn</span>
                      <strong>{money(selectedRental.platformCommissionAmount)}</strong>
                    </div>
                    <div>
                      <span>Thuế khấu trừ hộ (GTGT + TNCN)</span>
                      <strong>{money(selectedRental.withholdingTaxAmount)}</strong>
                    </div>
                    <div className="total-highlight">
                      <span>Thực nhận Chủ xe</span>
                      <strong>{money(selectedRental.partnerNetAmount)}</strong>
                    </div>
                  </div>
                )}

                {selectedRental.status === "PENDING_CONFIRMATION" && (
                  <div className="dual-actions">
                    <button
                      type="button"
                      className="primary-button"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => mutate(`/owners/rentals/${selectedRental.id}/confirm`, { approve: true }),
                          "Đã xác nhận đơn thuê!"
                        )
                      }
                    >
                      <Check size={16} /> Chấp nhận đơn thuê
                    </button>
                    <button
                      type="button"
                      className="secondary-button danger-text"
                      disabled={busy}
                      onClick={() => setRejectingRentalId(selectedRental.id)}
                    >
                      <X size={16} /> Từ chối đơn
                    </button>
                  </div>
                )}

                {["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(selectedRental.status) && (
                  <form
                    className="live-form surface-card"
                    style={{ background: "var(--surface-subtle)", margin: 0 }}
                    onSubmit={(e) => void handleCheckIn(e, selectedRental.id)}
                  >
                    <h2 style={{ fontSize: 16, fontWeight: 750 }}>Biên bản Check-in bàn giao xe</h2>
                    <div className="coordinate-fields">
                      <label>
                        ODO giao (km)
                        <input name="odometerKm" type="number" defaultValue={10000} required min={0} />
                      </label>
                      <label>
                        Mức nhiên liệu/pin (%)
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
                        Tình trạng xe
                        <input name="conditionNotes" placeholder="Tình trạng xe, vết trầy sẵn có..." />
                      </label>
                      <label>
                        PIN 4 số từ khách (tùy chọn)
                        <input name="pin" maxLength={4} placeholder="Nhập PIN để giao ngay" />
                      </label>
                    </div>
                    <button className="primary-button" disabled={busy}>
                      Xác nhận Check-in bàn giao
                    </button>
                  </form>
                )}

                {["IN_RENTAL", "OVERDUE"].includes(selectedRental.status) && (
                  <form
                    className="live-form surface-card"
                    style={{ background: "var(--surface-subtle)", margin: 0 }}
                    onSubmit={(e) => void handleCheckOut(e, selectedRental.id)}
                  >
                    <h2 style={{ fontSize: 16, fontWeight: 750 }}>
                      Biên bản Check-out thu hồi xe & Chi phí phát sinh
                    </h2>
                    <div className="coordinate-fields">
                      <label>
                        ODO trả (km)
                        <input name="odometerKm" type="number" defaultValue={10150} required min={0} />
                      </label>
                      <label>
                        Mức nhiên liệu/pin (%)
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
                      Ghi chú tình trạng khi nhận lại xe
                      <input name="conditionNotes" placeholder="Ghi chú khi nhận lại xe..." />
                    </label>
                    <fieldset>
                      <legend>Các khoản phát sinh (nếu có)</legend>
                      {extraDrafts.map((row, idx) => (
                        <div key={idx} className="extra-charge-row">
                          <select
                            value={row.category}
                            onChange={(e) =>
                              setExtraDrafts((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, category: e.target.value } : it))
                              )
                            }
                          >
                            <option value="CLEANING_FEE">Phí vệ sinh (chịu thuế)</option>
                            <option value="DAMAGE_FEE">Phí hư hỏng (chịu thuế)</option>
                            <option value="TOLL_AND_FINE">VETC / Phạt nguội (Miễn VAT)</option>
                          </select>
                          <input
                            type="number"
                            min={0}
                            placeholder="Số tiền (đ)"
                            value={row.amount}
                            onChange={(e) =>
                              setExtraDrafts((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, amount: e.target.value } : it))
                              )
                            }
                          />
                          <input
                            placeholder="Mô tả chi tiết..."
                            value={row.description}
                            onChange={(e) =>
                              setExtraDrafts((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it))
                              )
                            }
                          />
                          {extraDrafts.length > 1 && (
                            <button
                              type="button"
                              className="icon-button danger-text"
                              aria-label="Xóa dòng phí"
                              onClick={() => setExtraDrafts((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        type="button"
                        className="secondary-button compact"
                        onClick={() =>
                          setExtraDrafts((prev) => [
                            ...prev,
                            { category: "TOLL_AND_FINE", amount: "", description: "" }
                          ])
                        }
                      >
                        <Plus size={14} /> Thêm dòng phát sinh
                      </button>
                    </fieldset>
                    <button className="primary-button" disabled={busy}>
                      Hoàn tất Check-out
                    </button>
                  </form>
                )}

                {selectedRental.extensions
                  ?.filter((ext) => ext.status === "PENDING")
                  .map((ext) => (
                    <div className="surface-card" key={ext.id} style={{ display: "grid", gap: 10 }}>
                      <p style={{ fontSize: 13.5 }}>
                        Yêu cầu gia hạn đến <strong>{date(ext.newReturnAt)}</strong> (+
                        {money(ext.totalAmount)})
                      </p>
                      <div className="dual-actions">
                        <button
                          type="button"
                          className="primary-button compact"
                          onClick={() =>
                            void run(
                              () => mutate(`/owners/extensions/${ext.id}/review`, { approve: true }),
                              "Đã duyệt gia hạn."
                            )
                          }
                        >
                          Chấp nhận gia hạn
                        </button>
                        <button
                          type="button"
                          className="secondary-button compact danger-text"
                          onClick={() =>
                            void run(
                              () => mutate(`/owners/extensions/${ext.id}/review`, { approve: false }),
                              "Đã từ chối gia hạn."
                            )
                          }
                        >
                          Từ chối
                        </button>
                      </div>
                    </div>
                  ))}
              </>
            ) : (
              <p className="empty-copy">Chọn một đơn thuê bên trái để xử lý giao nhận & quyết toán.</p>
            )}
          </section>
        </div>
      )}

      {tab === "vehicles" && (
        <div className="catalog-split">
          <section style={{ display: "grid", gap: 14 }}>
            <div className="section-title-row">
              <h2>Đội xe đối tác của bạn ({vehicles.data?.length ?? 0})</h2>
              <span>Quản lý giá, chế độ thuê và lịch khóa bận</span>
            </div>
            <div className="vehicle-grid">
              {vehicles.data?.map((v) => (
                <article className="vehicle-option" key={v.id}>
                  <VehicleThumbnail vehicle={v} height={150} />
                  <div className="vehicle-card-body">
                    <div className="vehicle-card-header">
                      <div>
                        <h3>
                          {v.brand} {v.model}
                        </h3>
                        <small className="muted-copy">{v.vehicleType.name}</small>
                      </div>
                      <StatusBadge tone={statusTone(v.registrationStatus)}>
                        {labels[v.registrationStatus] ?? v.registrationStatus}
                      </StatusBadge>
                    </div>
                    <div className="vehicle-specs-row">
                      <span className="plate-pill">{v.plateNumber}</span>
                      <span className="spec-chip">{labels[v.supportedModes]}</span>
                      <span className="spec-chip">Cọc {money(v.securityDepositAmount)}</span>
                    </div>
                    <div className="vehicle-card-footer">
                      <div className="vehicle-price-block">
                        <strong>{money(v.dailyRate)}/ngày</strong>
                        <small>{money(v.hourlyRate)}/giờ</small>
                      </div>
                      <div className="vehicle-card-actions">
                        <button
                          type="button"
                          className="secondary-button compact"
                          onClick={() => setEditingVehicle(v)}
                        >
                          <Edit3 size={14} /> Sửa giá
                        </button>
                        <button
                          type="button"
                          className="secondary-button compact"
                          onClick={() => setSelectedVehicleForBlocks(v.id)}
                        >
                          <CalendarX size={14} /> Lịch bận
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {!vehicles.data?.length && (
              <div className="surface-card empty-copy">
                Bạn chưa đăng ký xe nào. Hãy đăng ký ở biểu mẫu bên cạnh.
              </div>
            )}
          </section>

          <aside className="surface-card">
            <form className="live-form" onSubmit={addVehicle} style={{ margin: 0 }}>
              <div>
                <span className="eyebrow">Bổ sung nguồn cung</span>
                <h2 style={{ fontSize: 18, fontWeight: 750, marginTop: 2 }}>Đăng ký xe cho thuê mới</h2>
              </div>
              <label>
                Loại xe
                <select name="vehicleTypeId" required>
                  {vehicleTypes.data?.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="coordinate-fields">
                <label>
                  Biển số
                  <input name="plateNumber" required placeholder="51H-888.99" />
                </label>
                <label>
                  Số chỗ
                  <input name="seats" type="number" defaultValue={5} min={1} max={45} />
                </label>
              </div>
              <div className="coordinate-fields">
                <label>
                  Hãng xe
                  <input name="brand" required placeholder="Toyota" />
                </label>
                <label>
                  Dòng xe
                  <input name="model" required placeholder="Corolla Cross" />
                </label>
              </div>
              <div className="coordinate-fields">
                <label>
                  Giá giờ (đ)
                  <input name="hourlyRate" type="number" defaultValue={140000} min={10000} required />
                </label>
                <label>
                  Giá ngày (đ)
                  <input name="dailyRate" type="number" defaultValue={950000} min={50000} required />
                </label>
              </div>
              <div className="coordinate-fields">
                <label>
                  Cọc thế chấp (đ)
                  <input name="securityDepositAmount" type="number" defaultValue={5000000} min={0} required />
                </label>
                <label>
                  Chế độ hỗ trợ
                  <select name="supportedModes" defaultValue="BOTH">
                    <option value="BOTH">Cả tự lái & có tài xế</option>
                    <option value="SELF_DRIVE">Chỉ tự lái</option>
                    <option value="WITH_DRIVER">Chỉ có tài xế</option>
                  </select>
                </label>
              </div>
              <label>
                Địa chỉ bãi giao nhận xe
                <input name="pickupAddress" required placeholder="72 Lê Thánh Tôn, Quận 1, TP.HCM" />
              </label>
              <label className="check-label">
                <input name="supportsDelivery" type="checkbox" defaultChecked /> Hỗ trợ giao xe tận nơi
              </label>
              <button className="primary-button" disabled={busy}>
                <Plus size={16} /> Đăng xe đối tác
              </button>
            </form>
          </aside>
        </div>
      )}

      {tab === "wallet" && wallet.data && (
        <div style={{ display: "grid", gap: 18 }}>
          <section className="metric-grid">
            <article className="metric-card hero-kpi">
              <div className="metric-card-top">
                <span>Số dư khả dụng</span>
                <span className="metric-icon metric-green">
                  <Wallet size={17} />
                </span>
              </div>
              <strong>{money(wallet.data.availableBalance)}</strong>
              <small>Sẵn sàng tạo lệnh rút về ngân hàng</small>
            </article>
            <article className="metric-card liability-kpi">
              <div className="metric-card-top">
                <span>Chờ quyết toán T+N</span>
                <span className="metric-icon metric-amber">
                  <ShieldCheck size={17} />
                </span>
              </div>
              <strong>{money(wallet.data.pendingSettlement)}</strong>
              <small>Doanh thu các chuyến đang thuê/chờ tất toán</small>
            </article>
            <article className="metric-card">
              <div className="metric-card-top">
                <span>Đang giữ (Rút tiền)</span>
                <span className="metric-icon metric-aqua">
                  <FileText size={17} />
                </span>
              </div>
              <strong>{money(wallet.data.heldBalance)}</strong>
              <small>Lệnh rút tiền đang chờ Admin duyệt</small>
            </article>
            <article className="metric-card cost-kpi">
              <div className="metric-card-top">
                <span>Nợ hoa hồng / Thuế</span>
                <span className="metric-icon metric-coral">
                  <Building2 size={17} />
                </span>
              </div>
              <strong>{money(wallet.data.platformReceivable)}</strong>
              <small>Hoa hồng & thuế từ các đơn thu tiền mặt</small>
            </article>
          </section>

          <div className="workspace-split">
            <section className="surface-card">
              <form className="live-form" onSubmit={withdraw} style={{ margin: 0 }}>
                <div>
                  <span className="eyebrow">Thanh toán đối tác</span>
                  <h2 style={{ fontSize: 18, fontWeight: 750, marginTop: 2 }}>
                    Yêu cầu rút tiền về tài khoản ngân hàng
                  </h2>
                </div>
                <label>
                  Số tiền rút (đ)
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
                  <input name="accountName" required placeholder="NGUYEN VAN A" />
                </label>
                <button className="primary-button" disabled={busy}>
                  Gửi lệnh rút tiền
                </button>
              </form>
            </section>

            <section className="surface-card" style={{ display: "grid", gap: 12 }}>
              <h2 style={{ fontSize: 17, fontWeight: 750 }}>Biến động ví & Khấu trừ thuế</h2>
              <div className="history-list">
                {wallet.data.transactions.slice(0, 12).map((tx) => (
                  <div className="history-row" key={tx.id}>
                    <div className="history-row-top">
                      <strong>{labels[tx.type] ?? tx.type}</strong>
                      <strong className="tabular">{money(tx.amount)}</strong>
                    </div>
                    <span>{tx.description}</span>
                    <small>{date(tx.createdAt)}</small>
                  </div>
                ))}
                {!wallet.data.transactions.length && <p className="empty-copy">Chưa có giao dịch ví.</p>}
              </div>
            </section>
          </div>
        </div>
      )}

      {selectedVehicleForBlocks && blockVehicle && (
        <Modal
          title={`Lịch bận · ${blockVehicle.brand} ${blockVehicle.model} (${blockVehicle.plateNumber})`}
          close={() => setSelectedVehicleForBlocks("")}
        >
          <div style={{ display: "grid", gap: 16 }}>
            <div className="history-list">
              {blocks.data?.map((b) => (
                <div className="history-row" key={b.id}>
                  <div className="history-row-top">
                    <strong>
                      {date(b.startAt)} → {date(b.endAt)}
                    </strong>
                    <button
                      type="button"
                      className="text-button danger-text"
                      onClick={() =>
                        void run(
                          () =>
                            mutate(
                              `/owners/me/vehicles/${selectedVehicleForBlocks}/blocks/${b.id}`,
                              {},
                              "DELETE"
                            ),
                          "Đã mở khóa lịch xe."
                        )
                      }
                    >
                      <Trash2 size={14} /> Mở khóa
                    </button>
                  </div>
                  <span>
                    {b.reason} {b.note ? `· ${b.note}` : ""}
                  </span>
                </div>
              ))}
              {!blocks.data?.length && <p className="empty-copy">Chưa có lịch khóa bận nào.</p>}
            </div>

            <form className="live-form" onSubmit={addBlock} style={{ margin: 0 }}>
              <h3 style={{ fontSize: 15, fontWeight: 750 }}>Thêm khung giờ khóa bận / bảo dưỡng</h3>
              <div className="coordinate-fields">
                <label>
                  Từ ngày giờ
                  <input name="startAt" type="datetime-local" required />
                </label>
                <label>
                  Đến ngày giờ
                  <input name="endAt" type="datetime-local" required />
                </label>
              </div>
              <label>
                Lý do
                <select name="reason" defaultValue="OWNER_USE">
                  <option value="OWNER_USE">Chủ xe sử dụng</option>
                  <option value="MAINTENANCE">Bảo dưỡng định kỳ</option>
                  <option value="REPAIR">Sửa chữa</option>
                </select>
              </label>
              <input name="note" placeholder="Ghi chú thêm (nếu có)" />
              <button className="primary-button" disabled={busy}>
                Khóa khung giờ
              </button>
            </form>
          </div>
        </Modal>
      )}

      {editingVehicle && (
        <Modal
          title={`Chỉnh sửa ${editingVehicle.brand} ${editingVehicle.model} (${editingVehicle.plateNumber})`}
          close={() => setEditingVehicle(null)}
        >
          <form className="live-form" onSubmit={updateVehicle} style={{ margin: 0 }}>
            <div className="coordinate-fields">
              <label>
                Giá giờ (đ)
                <input
                  name="hourlyRate"
                  type="number"
                  defaultValue={Number(editingVehicle.hourlyRate)}
                  min={10000}
                  required
                />
              </label>
              <label>
                Giá ngày (đ)
                <input
                  name="dailyRate"
                  type="number"
                  defaultValue={Number(editingVehicle.dailyRate)}
                  min={50000}
                  required
                />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Cọc thế chấp (đ)
                <input
                  name="securityDepositAmount"
                  type="number"
                  defaultValue={Number(editingVehicle.securityDepositAmount)}
                  min={0}
                  required
                />
              </label>
              <label>
                Chế độ hỗ trợ
                <select name="supportedModes" defaultValue={editingVehicle.supportedModes}>
                  <option value="BOTH">Cả tự lái & có tài xế</option>
                  <option value="SELF_DRIVE">Chỉ tự lái</option>
                  <option value="WITH_DRIVER">Chỉ có tài xế</option>
                </select>
              </label>
            </div>
            <label>
              Địa chỉ bãi giao nhận xe
              <input name="pickupAddress" defaultValue={editingVehicle.pickupAddress} required />
            </label>
            <label className="check-label">
              <input
                name="supportsDelivery"
                type="checkbox"
                defaultChecked={editingVehicle.supportsDelivery}
              />{" "}
              Hỗ trợ giao xe tận nơi
            </label>
            <label className="check-label">
              <input name="isActive" type="checkbox" defaultChecked={editingVehicle.isActive} /> Đang mở cho
              thuê
            </label>
            <button className="primary-button" disabled={busy}>
              Lưu thay đổi
            </button>
          </form>
        </Modal>
      )}

      {rejectingRentalId && (
        <ConfirmReasonModal
          title="Từ chối đơn thuê đối tác"
          description="Hệ thống sẽ hoàn toàn bộ tiền thuê và tiền cọc thế chấp cho khách hàng."
          label="Lý do từ chối"
          placeholder="VD: Xe đang bảo dưỡng đột xuất..."
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectingRentalId(null)}
          onConfirm={async (reason) => {
            await run(
              () => mutate(`/owners/rentals/${rejectingRentalId}/confirm`, { approve: false, reason }),
              "Đã từ chối đơn thuê & hoàn cọc khách."
            );
            setRejectingRentalId(null);
          }}
        />
      )}
    </div>
  );
}
