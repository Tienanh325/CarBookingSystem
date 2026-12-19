import { useState, type FormEvent } from "react";
import { Edit3, Fuel, PackagePlus, Plus, RefreshCw, Trash2 } from "lucide-react";
import { mutate } from "../services/api";
import { useResource } from "../services/live";
import { date, labels, money, type FuelPrice, type Page, type SupplyEntry, type Vehicle } from "../types";
import { Feedback, Modal, Pager, SearchControl } from "./LiveUI";
import { StatusBadge } from "./StatusBadge";

const SUPPLY_CATEGORIES: { value: SupplyEntry["category"]; label: string; defaultUnit: string }[] = [
  { value: "FUEL", label: "Nhiên liệu (Xăng / Dầu)", defaultUnit: "Lít" },
  { value: "ELECTRIC_CHARGING", label: "Điện sạc xe", defaultUnit: "kWh" },
  { value: "LUBRICANT", label: "Dầu nhớt & Dung dịch", defaultUnit: "Lít" },
  { value: "SPARE_PARTS", label: "Phụ tùng & Vật tư", defaultUnit: "Bộ" },
  { value: "CLEANING_SUPPLY", label: "Vật tư vệ sinh", defaultUnit: "Chai" },
  { value: "OTHER", label: "Nguyên liệu khác", defaultUnit: "Đơn vị" }
];

const FUEL_TYPES: { value: FuelPrice["fuelType"]; label: string }[] = [
  { value: "GASOLINE", label: "Xăng" },
  { value: "DIESEL", label: "Dầu" },
  { value: "ELECTRIC", label: "Xe điện" },
  { value: "HYBRID", label: "Xe lai xăng điện" }
];

function formatNumberInput(value: string | number | null | undefined, fallback: number) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function AdminFuelSuppliesView() {
  const fuelPricesRes = useResource<FuelPrice[]>("/admin/fuel-prices");
  const fleetRes = useResource<Page<Vehicle>>("/admin/vehicles?limit=100");

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [fuelFilter, setFuelFilter] = useState("");

  const supplyParams = new URLSearchParams({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(fuelFilter ? { fuelType: fuelFilter } : {}),
    page: String(page),
    limit: "12"
  });
  const suppliesRes = useResource<Page<SupplyEntry> & { totalAmount: number; totalQuantity: number }>(
    `/admin/supplies?${supplyParams}`
  );

  const [fuelModal, setFuelModal] = useState<FuelPrice | "new" | null>(null);
  const [supplyModal, setSupplyModal] = useState<SupplyEntry | "new" | null>(null);

  const [supplyCategory, setSupplyCategory] = useState<SupplyEntry["category"]>("FUEL");
  const [supplyFuelType, setSupplyFuelType] = useState<"" | FuelPrice["fuelType"]>("GASOLINE");
  const [supplyItemName, setSupplyItemName] = useState("");
  const [supplyUnit, setSupplyUnit] = useState("Lít");
  const [supplyQty, setSupplyQty] = useState("50");
  const [supplyUnitPrice, setSupplyUnitPrice] = useState("21500");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fuelPrices = Array.isArray(fuelPricesRes.data) ? fuelPricesRes.data : [];
  const editingFuel = fuelModal && fuelModal !== "new" ? fuelModal : null;
  const editingSupply = supplyModal && supplyModal !== "new" ? supplyModal : null;

  function openNewSupplyModal() {
    const defaultFuel = fuelPrices.find((f) => f.fuelType === "GASOLINE") ?? fuelPrices[0];
    setError("");
    setSupplyCategory("FUEL");
    setSupplyFuelType(defaultFuel?.fuelType ?? "GASOLINE");
    setSupplyItemName(defaultFuel?.label ?? "Xăng RON 95-III");
    setSupplyUnit(defaultFuel?.unit ?? "Lít");
    setSupplyQty("50");
    setSupplyUnitPrice(String(defaultFuel ? Number(defaultFuel.marketUnitPrice) : 21500));
    setSupplyModal("new");
  }

  function openEditSupplyModal(item: SupplyEntry) {
    setError("");
    setSupplyCategory(item.category);
    setSupplyFuelType(item.fuelType ?? "");
    setSupplyItemName(item.itemName);
    setSupplyUnit(item.unit);
    setSupplyQty(String(Number(item.quantity)));
    setSupplyUnitPrice(String(Number(item.unitPrice)));
    setSupplyModal(item);
  }

  function handleSelectFuelTypeInSupply(nextFuel: "" | FuelPrice["fuelType"]) {
    setSupplyFuelType(nextFuel);
    if (!nextFuel) return;
    const matched = fuelPrices.find((f) => f.fuelType === nextFuel);
    if (matched) {
      setSupplyUnit(matched.unit);
      setSupplyUnitPrice(String(Number(matched.marketUnitPrice)));
      if (!editingSupply) {
        setSupplyItemName(matched.label);
      }
      if (nextFuel === "ELECTRIC") setSupplyCategory("ELECTRIC_CHARGING");
      else if (supplyCategory === "ELECTRIC_CHARGING") setSupplyCategory("FUEL");
    }
  }

  async function saveFuelPrice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const f = new FormData(e.currentTarget);
    const payload = {
      ...(editingFuel ? {} : { fuelType: String(f.get("fuelType")) }),
      label: String(f.get("label")).trim(),
      unit: String(f.get("unit")).trim(),
      marketUnitPrice: Number(f.get("marketUnitPrice")),
      shortageFeePerPctCar: Number(f.get("shortageFeePerPctCar")),
      shortageFeePerPctMotorbike: Number(f.get("shortageFeePerPctMotorbike")),
      note: String(f.get("note") || "").trim() || null,
      isActive: f.get("isActive") === "on"
    };
    try {
      await mutate(
        editingFuel ? `/admin/fuel-prices/${editingFuel.id}` : "/admin/fuel-prices",
        payload,
        editingFuel ? "PATCH" : "POST"
      );
      setFuelModal(null);
      setNotice(editingFuel ? "Đã cập nhật bảng giá nhiên liệu." : "Đã thêm cấu hình giá nhiên liệu mới.");
      await fuelPricesRes.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveSupplyEntry(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const f = new FormData(e.currentTarget);
    const vehicleId = String(f.get("vehicleId") || "").trim();
    const importedAtRaw = String(f.get("importedAt") || "").trim();
    const payload = {
      vehicleId: vehicleId || null,
      category: supplyCategory,
      fuelType: supplyFuelType || null,
      itemName: supplyItemName.trim(),
      unit: supplyUnit.trim(),
      quantity: Number(supplyQty),
      unitPrice: Number(supplyUnitPrice),
      supplier: String(f.get("supplier") || "").trim() || null,
      ...(importedAtRaw ? { importedAt: new Date(importedAtRaw).toISOString() } : {}),
      note: String(f.get("note") || "").trim() || null,
      syncToOperatingExpense: f.get("syncToOperatingExpense") === "on"
    };
    try {
      await mutate(
        editingSupply ? `/admin/supplies/${editingSupply.id}` : "/admin/supplies",
        payload,
        editingSupply ? "PATCH" : "POST"
      );
      setSupplyModal(null);
      setNotice(
        editingSupply ? "Đã cập nhật phiếu nhập nguyên/nhiên liệu." : "Đã lưu phiếu nhập nguyên/nhiên liệu."
      );
      await suppliesRes.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteSupply(id: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mutate(`/admin/supplies/${id}`, {}, "DELETE");
      setNotice("Đã xóa phiếu nhập nguyên/nhiên liệu.");
      await suppliesRes.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const estimatedTotalCost = Math.round((Number(supplyQty) || 0) * (Number(supplyUnitPrice) || 0));

  return (
    <div className="space-y-6">
      {notice && <p className="inline-success">{notice}</p>}
      <Feedback error={error || fuelPricesRes.error || suppliesRes.error} />

      {/* Section 1: Bảng giá nhiên liệu chuẩn */}
      <section className="data-panel">
        <div className="data-panel-heading">
          <div>
            <h2>Bảng giá nhiên liệu &amp; Mức thu thiếu nhiên liệu khi trả xe</h2>
            <p className="muted-copy">
              Cấu hình đơn giá thị trường (Xăng, Dầu, Điện, Xe lai xăng điện) và mức phụ thu mỗi 1% thiếu hụt
              khi trả xe.
            </p>
          </div>
          <div className="dual-actions">
            <button
              type="button"
              className="icon-button"
              aria-label="Làm mới bảng giá nhiên liệu"
              onClick={() => void fuelPricesRes.reload()}
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              className="primary-button compact"
              onClick={() => {
                setError("");
                setFuelModal("new");
              }}
            >
              <Plus size={15} /> Thêm giá nhiên liệu
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Loại nhiên liệu</th>
                <th>Tên hiển thị</th>
                <th>Đơn giá thị trường</th>
                <th>Phí thiếu 1% (Ô tô)</th>
                <th>Phí thiếu 1% (Xe máy)</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {fuelPrices.map((fp) => (
                <tr key={fp.id}>
                  <td>
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Fuel size={14} /> {labels[fp.fuelType] ?? fp.fuelType}
                    </span>
                  </td>
                  <td>
                    <strong>{fp.label}</strong>
                    {fp.note && <small className="record-id">{fp.note}</small>}
                  </td>
                  <td className="tabular">
                    <strong>
                      {money(fp.marketUnitPrice)} / {fp.unit}
                    </strong>
                  </td>
                  <td className="tabular">{money(fp.shortageFeePerPctCar)} / %</td>
                  <td className="tabular">{money(fp.shortageFeePerPctMotorbike)} / %</td>
                  <td>
                    <StatusBadge tone={fp.isActive ? "success" : "neutral"}>
                      {fp.isActive ? "Đang áp dụng" : "Tạm tắt"}
                    </StatusBadge>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        setError("");
                        setFuelModal(fp);
                      }}
                    >
                      <Edit3 size={14} /> Cập nhật giá
                    </button>
                  </td>
                </tr>
              ))}
              {!fuelPricesRes.loading && fuelPrices.length === 0 && (
                <tr className="empty-table-row">
                  <td colSpan={7}>
                    Chưa có cấu hình giá nhiên liệu. Hãy nhấn &quot;Thêm giá nhiên liệu&quot;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Nhập nguyên / nhiên liệu & giá */}
      <section className="data-panel">
        <div className="data-panel-heading">
          <div>
            <h2>Quản lý Nhập nguyên liệu / Nhiên liệu &amp; Giá</h2>
            <p className="muted-copy">
              Tổng phiếu: <strong>{suppliesRes.data?.total ?? 0}</strong> · Tổng chi phí nhập theo bộ lọc:{" "}
              <strong className="tabular">{money(suppliesRes.data?.totalAmount ?? 0)}</strong>
            </p>
          </div>
          <button type="button" className="primary-button compact" onClick={openNewSupplyModal}>
            <PackagePlus size={15} /> Nhập nguyên/nhiên liệu
          </button>
        </div>

        <div className="filter-bar">
          <SearchControl
            value={search}
            onChange={(next) => {
              setSearch(next);
              setPage(1);
            }}
            placeholder="Tìm tên nguyên liệu, nhà cung cấp, biển số xe..."
          />
          <select
            className="select-control"
            aria-label="Lọc danh mục nguyên liệu"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả danh mục</option>
            {SUPPLY_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            className="select-control"
            aria-label="Lọc theo loại nhiên liệu"
            value={fuelFilter}
            onChange={(e) => {
              setFuelFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả nhiên liệu</option>
            {FUEL_TYPES.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="icon-button"
            aria-label="Làm mới danh sách nhập nguyên liệu"
            onClick={() => void suppliesRes.reload()}
          >
            <RefreshCw size={16} />
          </button>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Nguyên / Nhiên liệu</th>
                <th>Danh mục</th>
                <th>Xe / Nhà cung cấp</th>
                <th>Số lượng</th>
                <th>Đơn giá</th>
                <th>Thành tiền</th>
                <th>Hạch toán P&amp;L</th>
                <th>Ngày nhập</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {suppliesRes.data?.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.itemName}</strong>
                    {item.fuelType && (
                      <small className="record-id">
                        Nhiên liệu: {labels[item.fuelType] ?? item.fuelType}
                      </small>
                    )}
                  </td>
                  <td>{labels[item.category] ?? item.category}</td>
                  <td>
                    <span>
                      {item.vehicle
                        ? `${item.vehicle.plateNumber} · ${item.vehicle.brand} ${item.vehicle.model}`
                        : "Kho chung / Depot"}
                    </span>
                    {item.supplier && <small className="record-id">NCC: {item.supplier}</small>}
                  </td>
                  <td className="tabular">
                    {Number(item.quantity).toLocaleString("vi-VN")} {item.unit}
                  </td>
                  <td className="tabular">
                    {money(item.unitPrice)} / {item.unit}
                  </td>
                  <td className="tabular">
                    <strong>{money(item.totalCost)}</strong>
                  </td>
                  <td>
                    <StatusBadge tone={item.operatingExpenseId ? "success" : "neutral"}>
                      {item.operatingExpenseId ? "Đã đồng bộ chi phí" : "Chỉ lưu kho"}
                    </StatusBadge>
                  </td>
                  <td>{date(item.importedAt)}</td>
                  <td>
                    <div className="dual-actions">
                      <button
                        type="button"
                        className="icon-button"
                        aria-label="Sửa phiếu nhập"
                        onClick={() => openEditSupplyModal(item)}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-button danger-text"
                        aria-label="Xóa phiếu nhập"
                        disabled={busy}
                        onClick={() => void deleteSupply(item.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!suppliesRes.loading && (suppliesRes.data?.items.length ?? 0) === 0 && (
                <tr className="empty-table-row">
                  <td colSpan={9}>Chưa có phiếu nhập nguyên/nhiên liệu nào.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Pager
          page={page}
          pageSize={12}
          total={suppliesRes.data?.total ?? 0}
          itemLabel="phiếu nhập"
          change={setPage}
        />
      </section>

      {/* Modal: Bảng giá nhiên liệu */}
      {fuelModal && (
        <Modal
          title={
            editingFuel
              ? `Cập nhật giá ${labels[editingFuel.fuelType] ?? editingFuel.fuelType}`
              : "Thêm cấu hình giá nhiên liệu"
          }
          close={() => setFuelModal(null)}
        >
          <form key={editingFuel?.id ?? "new-fuel"} className="live-form" onSubmit={saveFuelPrice}>
            {!editingFuel && (
              <label>
                Loại nhiên liệu
                <select name="fuelType" defaultValue="GASOLINE">
                  {FUEL_TYPES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="coordinate-fields">
              <label>
                Tên hiển thị nhiên liệu
                <input
                  name="label"
                  required
                  minLength={2}
                  defaultValue={editingFuel?.label ?? ""}
                  placeholder="VD: Xăng RON 95-III"
                />
              </label>
              <label>
                Đơn vị tính
                <input
                  name="unit"
                  required
                  defaultValue={editingFuel?.unit ?? "Lít"}
                  placeholder="Lít / kWh"
                />
              </label>
            </div>
            <label>
              Đơn giá thị trường (đ / đơn vị)
              <input
                name="marketUnitPrice"
                type="number"
                min={0}
                step="1"
                required
                defaultValue={formatNumberInput(editingFuel?.marketUnitPrice, 21500)}
              />
            </label>
            <div className="coordinate-fields">
              <label>
                Phí thiếu 1% — Ô tô (đ)
                <input
                  name="shortageFeePerPctCar"
                  type="number"
                  min={0}
                  step="100"
                  required
                  defaultValue={formatNumberInput(editingFuel?.shortageFeePerPctCar, 15000)}
                />
              </label>
              <label>
                Phí thiếu 1% — Xe máy (đ)
                <input
                  name="shortageFeePerPctMotorbike"
                  type="number"
                  min={0}
                  step="100"
                  required
                  defaultValue={formatNumberInput(editingFuel?.shortageFeePerPctMotorbike, 3000)}
                />
              </label>
            </div>
            <label>
              Ghi chú
              <input
                name="note"
                defaultValue={editingFuel?.note ?? ""}
                placeholder="VD: Áp dụng theo giá điều chỉnh mới"
              />
            </label>
            <label className="check-label">
              <input name="isActive" type="checkbox" defaultChecked={editingFuel?.isActive ?? true} /> Kích
              hoạt áp dụng khi tính phí trả xe
            </label>
            <Feedback error={error} />
            <button className="primary-button" disabled={busy}>
              Lưu bảng giá nhiên liệu
            </button>
          </form>
        </Modal>
      )}

      {/* Modal: Nhập nguyên / nhiên liệu & giá */}
      {supplyModal && (
        <Modal
          title={editingSupply ? "Cập nhật phiếu nhập nguyên liệu" : "Nhập nguyên liệu / nhiên liệu & giá"}
          close={() => setSupplyModal(null)}
        >
          <form key={editingSupply?.id ?? "new-supply"} className="live-form" onSubmit={saveSupplyEntry}>
            <div className="coordinate-fields">
              <label>
                Danh mục
                <select
                  name="category"
                  value={supplyCategory}
                  onChange={(e) => {
                    const nextCat = e.target.value as SupplyEntry["category"];
                    setSupplyCategory(nextCat);
                    const matched = SUPPLY_CATEGORIES.find((c) => c.value === nextCat);
                    if (matched && !editingSupply) setSupplyUnit(matched.defaultUnit);
                  }}
                >
                  {SUPPLY_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Loại nhiên liệu (gợi ý giá)
                <select
                  name="fuelType"
                  value={supplyFuelType}
                  onChange={(e) => handleSelectFuelTypeInSupply(e.target.value as "" | FuelPrice["fuelType"])}
                >
                  <option value="">Không gắn loại nhiên liệu</option>
                  {FUEL_TYPES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label>
              Tên nguyên / nhiên liệu
              <input
                name="itemName"
                required
                minLength={2}
                value={supplyItemName}
                onChange={(e) => setSupplyItemName(e.target.value)}
                placeholder="VD: Xăng RON 95-III, Nhớt Castrol 5W-30..."
              />
            </label>

            <div className="coordinate-fields">
              <label>
                Số lượng
                <input
                  name="quantity"
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  value={supplyQty}
                  onChange={(e) => setSupplyQty(e.target.value)}
                />
              </label>
              <label>
                Đơn vị
                <input
                  name="unit"
                  required
                  value={supplyUnit}
                  onChange={(e) => setSupplyUnit(e.target.value)}
                  placeholder="Lít / kWh / Bộ"
                />
              </label>
            </div>

            <div className="coordinate-fields">
              <label>
                Đơn giá (đ / {supplyUnit || "đơn vị"})
                <input
                  name="unitPrice"
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={supplyUnitPrice}
                  onChange={(e) => setSupplyUnitPrice(e.target.value)}
                />
              </label>
              <label>
                Thành tiền tạm tính
                <input readOnly value={money(estimatedTotalCost)} className="tabular font-bold" />
              </label>
            </div>

            <div className="coordinate-fields">
              <label>
                Áp dụng cho xe (tùy chọn)
                <select name="vehicleId" defaultValue={editingSupply?.vehicleId ?? ""}>
                  <option value="">Kho chung / Depot đội xe</option>
                  {fleetRes.data?.items.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plateNumber} · {v.brand} {v.model}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Nhà cung cấp
                <input
                  name="supplier"
                  defaultValue={editingSupply?.supplier ?? ""}
                  placeholder="VD: Petrolimex Q1 / V-GREEN"
                />
              </label>
            </div>

            <label>
              Ngày giờ nhập
              <input
                name="importedAt"
                type="datetime-local"
                defaultValue={
                  editingSupply?.importedAt
                    ? new Date(new Date(editingSupply.importedAt).getTime() + 7 * 3_600_000)
                        .toISOString()
                        .slice(0, 16)
                    : ""
                }
              />
            </label>

            <label>
              Ghi chú
              <input
                name="note"
                defaultValue={editingSupply?.note ?? ""}
                placeholder="Số hóa đơn / chứng từ hoặc ghi chú thêm"
              />
            </label>

            <label className="check-label">
              <input
                name="syncToOperatingExpense"
                type="checkbox"
                defaultChecked={editingSupply ? Boolean(editingSupply.operatingExpenseId) : true}
              />
              Tự động hạch toán vào Chi phí vận hành (P&amp;L)
            </label>

            <Feedback error={error} />
            <button className="primary-button" disabled={busy}>
              {editingSupply ? "Cập nhật phiếu nhập" : "Lưu phiếu nhập nguyên/nhiên liệu"}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
