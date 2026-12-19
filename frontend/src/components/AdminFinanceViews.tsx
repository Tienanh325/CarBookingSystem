import { VehiclePickupFields, pickupPayload } from "./VehiclePickupFields";
import { useState, type FormEvent } from "react";
import { Check, Edit3, PauseCircle, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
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
import { Feedback, Modal, Pager, SearchControl } from "./LiveUI";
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
          <h2>Thuế giá trị gia tăng (VAT) và khấu trừ thuế tại nguồn</h2>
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
                  {labels[rule.taxType] ?? rule.taxType} · {labels[rule.appliesTo] ?? rule.appliesTo}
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
                      <option value="OUTPUT_VAT">Thuế giá trị gia tăng (VAT) đầu ra</option>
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
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const expenseParams = new URLSearchParams({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(category ? { category } : {}),
    page: String(page),
    limit: "15"
  });
  const resource = useResource<Page<OperatingExpense> & { totalAmount: number }>(
    `/admin/expenses?${expenseParams}`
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
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm mô tả chi phí, biển số hoặc mã đơn..."
        />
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
            "FUEL_AND_ENERGY",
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
      <Pager
        page={page}
        pageSize={15}
        total={resource.data?.total ?? 0}
        itemLabel="khoản chi"
        change={setPage}
      />
      {adding && (
        <Modal title="Ghi nhận chi phí vận hành" close={() => setAdding(false)}>
          <form className="live-form" onSubmit={createExpense}>
            <label>
              Hạng mục chi phí
              <select name="category" defaultValue="VEHICLE_MAINTENANCE">
                <option value="FUEL_AND_ENERGY">Nhiên liệu & Năng lượng sạc</option>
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

const FLEET_PAGE_SIZE = 10;

export function FleetView() {
  const [search, setSearch] = useState("");
  const [ownershipFilter, setOwnershipFilter] = useState<"" | "PLATFORM" | "PARTNER">("");
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({
    page: String(page),
    limit: String(FLEET_PAGE_SIZE)
  });
  if (search.trim()) params.set("search", search.trim());
  if (ownershipFilter) params.set("ownershipType", ownershipFilter);

  const resource = useResource<Page<Vehicle>>(`/admin/vehicles?${params}`);
  const types = useResource<VehicleType[]>("/admin/vehicle-types");
  const [vehicleModal, setVehicleModal] = useState<Vehicle | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editTarget = vehicleModal && vehicleModal !== "new" ? vehicleModal : null;

  async function saveVehicle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    const payload = {
      vehicleTypeId: String(f.get("vehicleTypeId")),
      plateNumber: String(f.get("plateNumber")).trim().toUpperCase(),
      brand: String(f.get("brand")).trim(),
      model: String(f.get("model")).trim(),
      year: Number(f.get("year")),
      transmission: String(f.get("transmission")),
      fuelType: String(f.get("fuelType") || "ELECTRIC"),
      seats: Number(f.get("seats")),
      supportedModes: String(f.get("supportedModes") || "BOTH"),
      supportsDelivery: f.get("supportsDelivery") === "on",
      hourlyRate: Number(f.get("hourlyRate")),
      dailyRate: Number(f.get("dailyRate")),
      securityDepositAmount: Number(f.get("securityDepositAmount")),
      ...pickupPayload(f)
    };
    try {
      await mutate(
        editTarget ? `/admin/vehicles/${editTarget.id}` : "/admin/vehicles",
        payload,
        editTarget ? "PATCH" : "POST"
      );
      setVehicleModal(null);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function changeVehicleStatus(id: string, status: "APPROVED" | "SUSPENDED") {
    setBusy(true);
    setError("");
    try {
      await mutate(`/admin/vehicles/${id}/review`, { status }, "PATCH");
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const items = resource.data?.items ?? [];

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Danh sách xe công ty và xe đối tác</h2>
          <p className="muted-copy">
            Quản lý đội xe tự doanh công ty (100% doanh thu) và theo dõi xe đối tác.
          </p>
        </div>
        <button className="primary-button compact" onClick={() => setVehicleModal("new")}>
          <Plus size={15} /> Thêm xe công ty
        </button>
      </div>
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm biển số, hãng/mẫu xe hoặc địa chỉ..."
        />
        <div className="filter-pills">
          {(
            [
              ["", "Tất cả"],
              ["PLATFORM", "Đội xe GoRent"],
              ["PARTNER", "Xe Đối tác"]
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`filter-chip ${ownershipFilter === val ? "active" : ""}`}
              onClick={() => {
                setOwnershipFilter(val);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          className="icon-button"
          title="Làm mới"
          aria-label="Làm mới"
          data-tooltip="Làm mới"
          onClick={() => void resource.reload()}
        >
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
              <th>Thao tác</th>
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
                <td>
                  <div className="dual-actions">
                    <button
                      type="button"
                      className="icon-button"
                      title="Sửa thông tin xe"
                      aria-label="Sửa thông tin xe"
                      data-tooltip="Sửa thông tin xe"
                      onClick={() => {
                        setError("");
                        setVehicleModal(v);
                      }}
                    >
                      <Pencil size={16} />
                    </button>
                    {v.registrationStatus === "APPROVED" ? (
                      <button
                        type="button"
                        className="icon-button icon-danger"
                        title="Tạm ngưng xe"
                        aria-label="Tạm ngưng xe"
                        data-tooltip="Tạm ngưng xe"
                        disabled={busy}
                        onClick={() => void changeVehicleStatus(v.id, "SUSPENDED")}
                      >
                        <PauseCircle size={16} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="icon-button icon-primary"
                        title={v.registrationStatus === "PENDING" ? "Duyệt xe" : "Mở lại xe"}
                        aria-label={v.registrationStatus === "PENDING" ? "Duyệt xe" : "Mở lại xe"}
                        data-tooltip={v.registrationStatus === "PENDING" ? "Duyệt xe" : "Mở lại xe"}
                        disabled={busy}
                        onClick={() => void changeVehicleStatus(v.id, "APPROVED")}
                      >
                        <Check size={16} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {resource.data && items.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={7}>Không có phương tiện phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        page={page}
        total={resource.data?.total ?? 0}
        pageSize={FLEET_PAGE_SIZE}
        itemLabel="phương tiện"
        change={setPage}
      />
      {vehicleModal && (
        <Modal
          title={editTarget ? `Sửa thông tin xe ${editTarget.plateNumber}` : "Thêm xe công ty"}
          close={() => setVehicleModal(null)}
        >
          <form key={editTarget?.id ?? "new-fleet"} className="live-form" onSubmit={saveVehicle}>
            <label>
              Loại xe
              <select
                key={`${editTarget?.id ?? "new"}-${types.data?.length ?? 0}`}
                name="vehicleTypeId"
                required
                defaultValue={editTarget?.vehicleType?.id ?? types.data?.[0]?.id ?? ""}
              >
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
                <input
                  name="plateNumber"
                  required
                  defaultValue={editTarget?.plateNumber ?? ""}
                  placeholder="51K-999.88"
                />
              </label>
              <label>
                Số chỗ
                <input
                  name="seats"
                  type="number"
                  required
                  defaultValue={editTarget?.seats ?? ""}
                  min={1}
                  max={45}
                />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Hãng
                <input name="brand" required defaultValue={editTarget?.brand ?? ""} placeholder="VinFast" />
              </label>
              <label>
                Mẫu xe
                <input name="model" required defaultValue={editTarget?.model ?? ""} placeholder="VF7 Plus" />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Nhiên liệu
                <select name="fuelType" defaultValue={editTarget?.fuelType ?? "ELECTRIC"}>
                  <option value="ELECTRIC">Xe điện</option>
                  <option value="GASOLINE">Xăng</option>
                  <option value="DIESEL">Dầu</option>
                  <option value="HYBRID">Xe lai xăng điện</option>
                </select>
              </label>
              <label>
                Chế độ
                <select name="supportedModes" defaultValue={editTarget?.supportedModes ?? "BOTH"}>
                  <option value="BOTH">Tự lái & Có tài xế</option>
                  <option value="SELF_DRIVE">Chỉ tự lái</option>
                  <option value="WITH_DRIVER">Chỉ có tài xế</option>
                </select>
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Giá giờ (đ)
                <input name="hourlyRate" type="number" defaultValue={editTarget?.hourlyRate ?? ""} required />
              </label>
              <label>
                Giá ngày (đ)
                <input name="dailyRate" type="number" defaultValue={editTarget?.dailyRate ?? ""} required />
              </label>
            </div>
            <label>
              Cọc thế chấp (đ)
              <input
                name="securityDepositAmount"
                type="number"
                defaultValue={editTarget?.securityDepositAmount ?? ""}
                required
              />
            </label>
            <div className="coordinate-fields">
              <label>
                Năm sản xuất
                <input
                  type="number"
                  required
                  min={2000}
                  max={2030}
                  name="year"
                  defaultValue={editTarget?.year ?? ""}
                />
              </label>
              <label>
                Hộp số
                <select name="transmission" required defaultValue={editTarget?.transmission ?? ""}>
                  <option value="">Chọn hộp số</option>
                  <option value="AUTO">Tự động</option>
                  <option value="MANUAL">Số sàn</option>
                </select>
              </label>
            </div>
            <VehiclePickupFields vehicle={editTarget} disabled={busy} />
            <label className="check-label">
              <input
                name="supportsDelivery"
                type="checkbox"
                defaultChecked={editTarget?.supportsDelivery ?? true}
              />{" "}
              Giao xe tận nơi
            </label>
            <Feedback error={error} />
            <button className="primary-button" disabled={busy}>
              {editTarget ? "Lưu thông tin xe" : "Lưu xe công ty"}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

const VEHICLE_TYPES_PAGE_SIZE = 8;

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function VehicleTypesView() {
  const resource = useResource<VehicleType[]>("/admin/vehicle-types");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<VehicleType | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const item = editing && editing !== "new" ? editing : null;
  const query = normalizeText(search);
  const typeList = Array.isArray(resource.data) ? resource.data : [];
  const allItems = typeList.filter(
    (vt) =>
      !query ||
      normalizeText(vt.code).includes(query) ||
      normalizeText(vt.name).includes(query) ||
      normalizeText(vt.requiredLicenseClass).includes(query)
  );
  const total = allItems.length;
  const totalPages = Math.max(1, Math.ceil(total / VEHICLE_TYPES_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedItems = allItems.slice(
    (currentPage - 1) * VEHICLE_TYPES_PAGE_SIZE,
    currentPage * VEHICLE_TYPES_PAGE_SIZE
  );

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
      <div className="filter-bar">
        <SearchControl
          value={search}
          onChange={(next) => {
            setSearch(next);
            setPage(1);
          }}
          placeholder="Tìm mã, tên phân khúc hoặc hạng GPLX..."
        />
        <button
          type="button"
          className="icon-button"
          title="Làm mới"
          aria-label="Làm mới"
          data-tooltip="Làm mới"
          onClick={() => void resource.reload()}
        >
          <RefreshCw size={16} />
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
            {pagedItems.map((vt) => (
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
            {!resource.loading && pagedItems.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={7}>Chưa có phân khúc xe nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        page={currentPage}
        total={total}
        pageSize={VEHICLE_TYPES_PAGE_SIZE}
        itemLabel="phân khúc"
        change={setPage}
      />
      {editing && (
        <Modal title={item ? "Sửa phân khúc xe" : "Thêm phân khúc xe"} close={() => setEditing(null)}>
          <form key={item?.id ?? "new"} className="live-form" onSubmit={save}>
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
                <select
                  name="requiredLicenseClass"
                  required
                  defaultValue={(item?.requiredLicenseClass ?? "B1").toUpperCase()}
                >
                  {[
                    ["A1", "Hạng A1 — Xe máy dưới 175cc"],
                    ["A2", "Hạng A2 — Mô tô từ 175cc"],
                    ["A", "Hạng A — Mô tô phân khối lớn"],
                    ["B1", "Hạng B1 — Ô tô số tự động ≤ 9 chỗ"],
                    ["B2", "Hạng B2 — Ô tô số sàn & tự động ≤ 9 chỗ"],
                    ["B", "Hạng B — Ô tô ≤ 9 chỗ (chuẩn mới)"],
                    ["C", "Hạng C — Ô tô tải trên 3.5 tấn"],
                    ["D", "Hạng D — Ô tô 10–30 chỗ"],
                    ["E", "Hạng E — Ô tô trên 30 chỗ"]
                  ].map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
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
