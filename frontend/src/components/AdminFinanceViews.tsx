import { useState, type FormEvent } from "react";
import { Edit3, Plus, RefreshCw, Trash2 } from "lucide-react";
import { mutate } from "../services/api";
import { useResource } from "../services/live";
import {
  date,
  labels,
  money,
  type OperatingExpense,
  type Page,
  type TaxRule,
  type Vehicle,
  type VehicleType
} from "../types";
import { Feedback, Modal } from "./LiveUI";
import { StatusBadge, statusTone } from "./StatusBadge";

export function TaxRulesView() {
  const resource = useResource<TaxRule[]>("/admin/tax-rules");
  const [editing, setEditing] = useState<TaxRule | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const item = editing && editing !== "new" ? editing : null;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      await mutate(
        item ? `/admin/tax-rules/${item.id}` : "/admin/tax-rules",
        {
          ...(item
            ? {}
            : {
                code: String(f.get("code")).toUpperCase(),
                taxType: String(f.get("taxType")),
                appliesTo: String(f.get("appliesTo"))
              }),
          name: String(f.get("name")),
          rate: Number(f.get("rate")),
          taxInclusive: f.get("taxInclusive") === "on",
          isActive: f.get("isActive") === "on"
        },
        item ? "PATCH" : "POST"
      );
      setEditing(null);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Thuế VAT & Khấu trừ thuế tại nguồn</h2>
          <p className="muted-copy">
            Cấu hình thuế GTGT đầu ra sàn và thuế khấu trừ hộ chủ xe/tài xế cá nhân.
          </p>
        </div>
        <button className="primary-button compact" onClick={() => setEditing("new")}>
          <Plus size={15} /> Thêm quy tắc thuế
        </button>
      </div>
      <Feedback error={resource.error || error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mã thuế</th>
              <th>Tên</th>
              <th>Loại thuế</th>
              <th>Thuế suất</th>
              <th>Cách tính</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.map((rule) => (
              <tr key={rule.id}>
                <td>
                  <strong className="mono">{rule.code}</strong>
                </td>
                <td>{rule.name}</td>
                <td>
                  {rule.taxType} · {rule.appliesTo}
                </td>
                <td className="tabular">
                  <strong>{(Number(rule.rate) * 100).toFixed(2)}%</strong>
                </td>
                <td>{rule.taxInclusive ? "Đã gồm trong giá" : "Khấu trừ / cộng thêm"}</td>
                <td>
                  <StatusBadge tone={rule.isActive ? "success" : "neutral"}>
                    {rule.isActive ? "Đang áp dụng" : "Tạm tắt"}
                  </StatusBadge>
                </td>
                <td>
                  <button className="text-button" onClick={() => setEditing(rule)}>
                    <Edit3 size={14} /> Sửa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <Modal title={item ? "Sửa quy tắc thuế" : "Thêm quy tắc thuế"} close={() => setEditing(null)}>
          <form className="live-form" onSubmit={save}>
            {!item && (
              <>
                <label>
                  Mã quy tắc
                  <input name="code" required minLength={2} placeholder="VD: OUTPUT_VAT_8" />
                </label>
                <div className="coordinate-fields">
                  <label>
                    Loại thuế
                    <select name="taxType" defaultValue="OUTPUT_VAT">
                      <option value="OUTPUT_VAT">VAT đầu ra sàn</option>
                      <option value="PARTNER_VAT_WITHHOLD">GTGT khấu trừ hộ Chủ xe</option>
                      <option value="PARTNER_PIT_WITHHOLD">TNCN khấu trừ hộ Chủ xe</option>
                      <option value="DRIVER_WITHHOLDING">Khấu trừ hộ Tài xế</option>
                    </select>
                  </label>
                  <label>
                    Đối tượng áp dụng
                    <select name="appliesTo" defaultValue="PLATFORM_REVENUE">
                      <option value="PLATFORM_REVENUE">Doanh thu sàn</option>
                      <option value="INDIVIDUAL_PARTNER">Chủ xe cá nhân</option>
                      <option value="FREELANCE_DRIVER">Tài xế đối tác</option>
                    </select>
                  </label>
                </div>
              </>
            )}
            <label>
              Tên quy tắc thuế
              <input name="name" required defaultValue={item?.name ?? ""} />
            </label>
            <label>
              Thuế suất (vd 0.1 = 10%, 0.05 = 5%)
              <input
                name="rate"
                type="number"
                step="0.001"
                min={0}
                max={0.5}
                required
                defaultValue={item ? Number(item.rate) : 0.1}
              />
            </label>
            <label className="check-label">
              <input name="taxInclusive" type="checkbox" defaultChecked={item?.taxInclusive ?? true} /> Đã gồm
              trong giá niêm yết
            </label>
            <label className="check-label">
              <input name="isActive" type="checkbox" defaultChecked={item?.isActive ?? true} /> Kích hoạt
            </label>
            <Feedback error={error} />
            <button className="primary-button" disabled={busy}>
              Lưu cấu hình thuế
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

export function ExpensesView() {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const resource = useResource<Page<OperatingExpense> & { totalAmount: number }>(
    `/admin/expenses?${new URLSearchParams({ ...(category ? { category } : {}), page: String(page), limit: "15" })}`
  );
  const fleet = useResource<Page<Vehicle>>("/admin/vehicles?limit=100");

  async function createExpense(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    const vehicleId = String(f.get("vehicleId") || "");
    try {
      await mutate("/admin/expenses", {
        ...(vehicleId ? { vehicleId } : {}),
        category: String(f.get("category")),
        amount: Number(f.get("amount")),
        description: String(f.get("description"))
      });
      setAdding(false);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await mutate(`/admin/expenses/${id}`, {}, "DELETE");
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const total = resource.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / 15));

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Chi phí Vận hành & Khấu hao đội xe</h2>
          <p className="muted-copy">
            Tổng chi phí bộ lọc: <strong className="tabular">{money(resource.data?.totalAmount ?? 0)}</strong>{" "}
            (khấu trừ trực tiếp vào Lợi nhuận ròng)
          </p>
        </div>
        <button className="primary-button compact" onClick={() => setAdding(true)}>
          <Plus size={15} /> Ghi nhận chi phí
        </button>
      </div>
      <div className="filter-bar">
        <select
          className="select-control"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả hạng mục</option>
          {[
            "VEHICLE_MAINTENANCE",
            "VEHICLE_INSURANCE",
            "VEHICLE_REGISTRATION",
            "VEHICLE_REPAIR",
            "VEHICLE_CLEANING",
            "PARKING_FEE",
            "PAYMENT_GATEWAY_FEE",
            "CLAIM_SUPPORT",
            "OTHER"
          ].map((c) => (
            <option key={c} value={c}>
              {labels[c] ?? c}
            </option>
          ))}
        </select>
        <button className="icon-button" aria-label="Làm mới" onClick={() => void resource.reload()}>
          <RefreshCw size={16} />
        </button>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Hạng mục</th>
              <th>Xe / Đơn liên quan</th>
              <th>Mô tả</th>
              <th>Số tiền</th>
              <th>Ngày ghi nhận</th>
              <th>Xóa</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((exp) => (
              <tr key={exp.id}>
                <td>{labels[exp.category] ?? exp.category}</td>
                <td>
                  {exp.vehicle
                    ? `${exp.vehicle.plateNumber} · ${exp.vehicle.brand} ${exp.vehicle.model}`
                    : (exp.rental?.bookingCode ?? "Chi phí chung sàn")}
                </td>
                <td>{exp.description}</td>
                <td className="tabular">
                  <strong>{money(exp.amount)}</strong>
                </td>
                <td>{date(exp.incurredAt)}</td>
                <td>
                  <button
                    className="icon-button danger-text"
                    aria-label="Xóa chi phí"
                    disabled={busy}
                    onClick={() => void remove(exp.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <span>
          Trang {page}/{pages} · {total} khoản chi
        </span>
        <div>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Trước
          </button>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Sau
          </button>
        </div>
      </div>
      {adding && (
        <Modal title="Ghi nhận chi phí vận hành" close={() => setAdding(false)}>
          <form className="live-form" onSubmit={createExpense}>
            <label>
              Hạng mục chi phí
              <select name="category" defaultValue="VEHICLE_MAINTENANCE">
                <option value="VEHICLE_MAINTENANCE">Bảo dưỡng định kỳ</option>
                <option value="VEHICLE_INSURANCE">Bảo hiểm thân vỏ / TNDS</option>
                <option value="VEHICLE_REGISTRATION">Đăng kiểm & phí đường bộ</option>
                <option value="VEHICLE_REPAIR">Sửa chữa sự cố</option>
                <option value="VEHICLE_CLEANING">Rửa xe / dọn nội thất</option>
                <option value="PARKING_FEE">Phí bến bãi</option>
                <option value="PAYMENT_GATEWAY_FEE">Phí cổng thanh toán</option>
                <option value="CLAIM_SUPPORT">Bồi thường / hỗ trợ</option>
                <option value="OTHER">Chi phí khác</option>
              </select>
            </label>
            <label>
              Áp dụng cho xe (tùy chọn)
              <select name="vehicleId" defaultValue="">
                <option value="">Chi phí vận hành chung</option>
                {fleet.data?.items.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plateNumber} · {v.brand} {v.model} ({labels[v.ownershipType]})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Số tiền (đ)
              <input name="amount" type="number" min={1000} required />
            </label>
            <label>
              Mô tả chi tiết
              <input
                name="description"
                required
                minLength={3}
                placeholder="VD: Thay nhớt & bảo dưỡng 20.000km"
              />
            </label>
            <Feedback error={error} />
            <button className="primary-button" disabled={busy}>
              Lưu chi phí
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

export function FleetView() {
  const resource = useResource<Page<Vehicle>>("/admin/vehicles?limit=100");
  const types = useResource<VehicleType[]>("/admin/vehicle-types");
  const [ownershipFilter, setOwnershipFilter] = useState<"" | "PLATFORM" | "PARTNER">("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function addPlatformVehicle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      await mutate("/admin/vehicles", {
        vehicleTypeId: String(f.get("vehicleTypeId")),
        plateNumber: String(f.get("plateNumber")),
        brand: String(f.get("brand")),
        model: String(f.get("model")),
        year: Number(f.get("year") || 2025),
        transmission: String(f.get("transmission") || "AUTO"),
        fuelType: String(f.get("fuelType") || "ELECTRIC"),
        seats: Number(f.get("seats") || 5),
        supportedModes: String(f.get("supportedModes") || "BOTH"),
        supportsDelivery: f.get("supportsDelivery") === "on",
        hourlyRate: Number(f.get("hourlyRate")),
        dailyRate: Number(f.get("dailyRate")),
        securityDepositAmount: Number(f.get("securityDepositAmount")),
        pickupAddress: String(f.get("pickupAddress")),
        pickupLat: 10.7769,
        pickupLng: 106.7009
      });
      setAdding(false);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const items = (resource.data?.items ?? []).filter(
    (v) => !ownershipFilter || v.ownershipType === ownershipFilter
  );

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Đội xe Platform (B2C) & Tổng hợp toàn sàn</h2>
          <p className="muted-copy">
            Quản lý đội xe tự doanh công ty (100% doanh thu) và theo dõi xe đối tác.
          </p>
        </div>
        <button className="primary-button compact" onClick={() => setAdding(true)}>
          <Plus size={15} /> Thêm xe công ty (B2C)
        </button>
      </div>
      <div className="filter-bar">
        <div className="filter-pills">
          {(
            [
              ["", "Tất cả"],
              ["PLATFORM", "Đội xe GoRent (B2C)"],
              ["PARTNER", "Xe Đối tác (P2P)"]
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`filter-chip ${ownershipFilter === val ? "active" : ""}`}
              onClick={() => setOwnershipFilter(val)}
            >
              {label}
            </button>
          ))}
        </div>
        <button className="icon-button" aria-label="Làm mới" onClick={() => void resource.reload()}>
          <RefreshCw size={16} />
        </button>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Biển số & Mẫu xe</th>
              <th>Mô hình</th>
              <th>Phân khúc</th>
              <th>Chế độ</th>
              <th>Giá ngày / Cọc</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {items.map((v) => (
              <tr key={v.id}>
                <td>
                  <strong>
                    <span className="mono">{v.plateNumber}</span> · {v.brand} {v.model}
                  </strong>
                  <small className="record-id">{v.pickupAddress}</small>
                </td>
                <td>
                  <StatusBadge tone={v.ownershipType === "PLATFORM" ? "info" : "violet"}>
                    {labels[v.ownershipType] ?? v.ownershipType}
                  </StatusBadge>
                </td>
                <td>{v.vehicleType.name}</td>
                <td>{labels[v.supportedModes] ?? v.supportedModes}</td>
                <td className="tabular">
                  <strong>{money(v.dailyRate)}</strong>
                  <small className="record-id">Cọc: {money(v.securityDepositAmount)}</small>
                </td>
                <td>
                  <StatusBadge tone={statusTone(v.registrationStatus)}>
                    {labels[v.registrationStatus] ?? v.registrationStatus}
                  </StatusBadge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adding && (
        <Modal title="Thêm xe Đội xe Công ty (Model B - 100% DT sàn)" close={() => setAdding(false)}>
          <form className="live-form" onSubmit={addPlatformVehicle}>
            <label>
              Loại xe
              <select name="vehicleTypeId" required>
                {types.data?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="coordinate-fields">
              <label>
                Biển số
                <input name="plateNumber" required placeholder="51K-999.88" />
              </label>
              <label>
                Số chỗ
                <input name="seats" type="number" defaultValue={5} min={1} max={45} />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Hãng
                <input name="brand" required placeholder="VinFast" />
              </label>
              <label>
                Mẫu xe
                <input name="model" required placeholder="VF7 Plus" />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Nhiên liệu
                <select name="fuelType" defaultValue="ELECTRIC">
                  <option value="ELECTRIC">Xe điện</option>
                  <option value="GASOLINE">Xăng</option>
                  <option value="DIESEL">Dầu</option>
                  <option value="HYBRID">Hybrid</option>
                </select>
              </label>
              <label>
                Chế độ
                <select name="supportedModes" defaultValue="BOTH">
                  <option value="BOTH">Tự lái & Có tài xế</option>
                  <option value="SELF_DRIVE">Chỉ tự lái</option>
                  <option value="WITH_DRIVER">Chỉ có tài xế</option>
                </select>
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Giá giờ (đ)
                <input name="hourlyRate" type="number" defaultValue={150000} required />
              </label>
              <label>
                Giá ngày (đ)
                <input name="dailyRate" type="number" defaultValue={950000} required />
              </label>
            </div>
            <label>
              Cọc thế chấp (đ)
              <input name="securityDepositAmount" type="number" defaultValue={5000000} required />
            </label>
            <label>
              Địa chỉ Depot
              <input name="pickupAddress" required defaultValue="Depot GoRent Quận 1, TP.HCM" />
            </label>
            <label className="check-label">
              <input name="supportsDelivery" type="checkbox" defaultChecked /> Giao xe tận nơi
            </label>
            <Feedback error={error} />
            <button className="primary-button" disabled={busy}>
              Lưu xe công ty
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

export function VehicleTypesView() {
  const resource = useResource<VehicleType[]>("/admin/vehicle-types");
  const [editing, setEditing] = useState<VehicleType | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const item = editing && editing !== "new" ? editing : null;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      await mutate(
        item ? `/admin/vehicle-types/${item.id}` : "/admin/vehicle-types",
        {
          code: String(f.get("code")).toUpperCase(),
          name: String(f.get("name")),
          category: String(f.get("category") || "CAR"),
          capacity: Number(f.get("capacity")),
          requiredLicenseClass: String(f.get("requiredLicenseClass")).toUpperCase(),
          defaultHourlyRate: Number(f.get("defaultHourlyRate")),
          defaultDailyRate: Number(f.get("defaultDailyRate")),
          defaultDeposit: Number(f.get("defaultDeposit"))
        },
        item ? "PATCH" : "POST"
      );
      setEditing(null);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Danh mục Phân khúc Xe & Hạng GPLX bắt buộc</h2>
          <p className="muted-copy">
            Thiết lập chuẩn giá tham chiếu, mức cọc và bằng lái tối thiểu cho mỗi phân khúc.
          </p>
        </div>
        <button className="primary-button compact" onClick={() => setEditing("new")}>
          <Plus size={15} /> Thêm phân khúc
        </button>
      </div>
      <Feedback error={resource.error || error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên phân khúc</th>
              <th>Nhóm</th>
              <th>Số chỗ</th>
              <th>GPLX yêu cầu</th>
              <th>Giá tham chiếu / Cọc</th>
              <th>Sửa</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.map((vt) => (
              <tr key={vt.id}>
                <td>
                  <strong className="mono">{vt.code}</strong>
                </td>
                <td>{vt.name}</td>
                <td>{labels[vt.category] ?? vt.category}</td>
                <td>{vt.capacity} chỗ</td>
                <td>
                  <StatusBadge tone="info">Hạng {vt.requiredLicenseClass}</StatusBadge>
                </td>
                <td className="tabular">
                  {money(vt.defaultDailyRate)}/ngày · Cọc {money(vt.defaultDeposit)}
                </td>
                <td>
                  <button className="text-button" onClick={() => setEditing(vt)}>
                    <Edit3 size={14} /> Sửa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <Modal title={item ? "Sửa phân khúc xe" : "Thêm phân khúc xe"} close={() => setEditing(null)}>
          <form className="live-form" onSubmit={save}>
            <div className="coordinate-fields">
              <label>
                Mã phân khúc
                <input name="code" required defaultValue={item?.code ?? ""} placeholder="CAR4 / SUV" />
              </label>
              <label>
                Nhóm
                <select name="category" defaultValue={item?.category ?? "CAR"}>
                  <option value="CAR">Ô tô</option>
                  <option value="MOTORBIKE">Xe máy</option>
                </select>
              </label>
            </div>
            <label>
              Tên hiển thị
              <input name="name" required defaultValue={item?.name ?? ""} />
            </label>
            <div className="coordinate-fields">
              <label>
                Số chỗ
                <input name="capacity" type="number" required defaultValue={item?.capacity ?? 4} />
              </label>
              <label>
                Hạng GPLX tối thiểu
                <input
                  name="requiredLicenseClass"
                  required
                  defaultValue={item?.requiredLicenseClass ?? "B1"}
                />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Giá giờ mặc định
                <input
                  name="defaultHourlyRate"
                  type="number"
                  required
                  defaultValue={Number(item?.defaultHourlyRate ?? 120000)}
                />
              </label>
              <label>
                Giá ngày mặc định
                <input
                  name="defaultDailyRate"
                  type="number"
                  required
                  defaultValue={Number(item?.defaultDailyRate ?? 800000)}
                />
              </label>
            </div>
            <label>
              Cọc mặc định
              <input
                name="defaultDeposit"
                type="number"
                required
                defaultValue={Number(item?.defaultDeposit ?? 5000000)}
              />
            </label>
            <Feedback error={error} />
            <button className="primary-button" disabled={busy}>
              Lưu phân khúc
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
