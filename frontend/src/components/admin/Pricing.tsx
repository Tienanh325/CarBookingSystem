import { useState, type FormEvent } from "react";
import { Plus, RefreshCw } from "lucide-react";

import { Feedback, Modal, SearchControl } from "../LiveUI";

import { StatusBadge } from "../StatusBadge";
import { mutate } from "../../services/api";
import { useResource } from "../../services/live";

import { labels, money, type Promotion, type VehicleType } from "../../types";

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
}

export function SurchargeView({ canManageRules }: { canManageRules: boolean }) {
  const rules =
    useResource<
      { id: string; name: string; type: string; multiplier: string; fixedAmount: string; isActive: boolean }[]
    >("/admin/surcharges");
  const types = useResource<VehicleType[]>("/admin/vehicle-types");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const daysRaw = String(f.get("daysOfWeek") || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .map(Number);
      await mutate("/admin/surcharges", {
        name: String(f.get("name")),
        type: String(f.get("type")),
        vehicleTypeId: f.get("vehicleTypeId") ? String(f.get("vehicleTypeId")) : null,
        multiplier: Number(f.get("multiplier") || 1),
        fixedAmount: Number(f.get("fixedAmount") || 0),
        ...(daysRaw.length ? { daysOfWeek: daysRaw } : {}),
        isActive: true
      });
      setAdding(false);
      await rules.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Quy tắc phụ phí (Cuối tuần, Lễ, Giờ cao điểm)</h2>
          <p className="muted-copy">Hệ số nhân hoặc phụ phí cố định theo khung giờ và loại xe.</p>
        </div>
        {canManageRules && (
          <button className="primary-button compact" onClick={() => setAdding(true)}>
            <Plus size={15} /> Thêm phụ phí
          </button>
        )}
      </div>
      <Feedback error={error || rules.error} loading={rules.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Tên</th>
              <th>Loại</th>
              <th>Hệ số</th>
              <th>Cố định</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {rules.data?.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.name}</strong>
                </td>
                <td>{labels[r.type] ?? r.type}</td>
                <td className="tabular">x{r.multiplier}</td>
                <td className="tabular">{money(r.fixedAmount)}</td>
                <td>
                  <StatusBadge tone={r.isActive ? "success" : "neutral"}>
                    {r.isActive ? "Đang áp dụng" : "Tắt"}
                  </StatusBadge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adding && (
        <Modal title="Thêm quy tắc phụ phí" close={() => setAdding(false)}>
          <form className="live-form" onSubmit={save}>
            <label>
              Tên phụ phí
              <input name="name" required placeholder="VD: Phụ phí lễ 30/4" />
            </label>
            <div className="coordinate-fields">
              <label>
                Loại phụ phí
                <select name="type" defaultValue="WEEKEND">
                  <option value="WEEKEND">Cuối tuần</option>
                  <option value="HOLIDAY">Ngày lễ</option>
                  <option value="PEAK_HOUR">Giờ cao điểm</option>
                  <option value="OUT_OF_HOURS">Ngoài giờ</option>
                </select>
              </label>
              <label>
                Loại xe áp dụng
                <select name="vehicleTypeId" defaultValue="">
                  <option value="">Tất cả loại xe</option>
                  {types.data?.map((vt) => (
                    <option key={vt.id} value={vt.id}>
                      {vt.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Hệ số nhân
                <input name="multiplier" type="number" step="0.05" defaultValue={1.1} />
              </label>
              <label>
                Phí cố định (đ)
                <input name="fixedAmount" type="number" defaultValue={0} />
              </label>
            </div>
            <label>
              Thứ trong tuần (0=CN, 6=T7)
              <input name="daysOfWeek" placeholder="vd: 0,6" />
            </label>
            <button className="primary-button">Lưu quy tắc</button>
          </form>
        </Modal>
      )}
    </section>
  );
}

export function PromotionsView() {
  const resource = useResource<Promotion[]>("/admin/promotions");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  const query = normalizeSearch(search);
  const promotionList = Array.isArray(resource.data) ? resource.data : [];
  const filteredPromotions = promotionList.filter(
    (p) => !query || normalizeSearch(p.code).includes(query) || normalizeSearch(p.name).includes(query)
  );

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      await mutate("/admin/promotions", {
        code: String(f.get("code")).toUpperCase(),
        name: String(f.get("name")),
        type: String(f.get("type")),
        sponsorType: String(f.get("sponsorType")),
        platformShareRate: Number(f.get("platformShareRate")),
        value: Number(f.get("value")),
        maxDiscount: f.get("maxDiscount") ? Number(f.get("maxDiscount")) : undefined,
        minOrderAmount: Number(f.get("minOrderAmount") || 0),
        usageLimit: Number(f.get("usageLimit") || 100),
        startsAt: new Date().toISOString(),
        endsAt: new Date(Date.now() + 60 * 86_400_000).toISOString(),
        isActive: true
      });
      setAdding(false);
      await resource.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Khuyến mãi và tỷ lệ tài trợ</h2>
          <p className="muted-copy">
            Phần trợ giá của sàn sẽ được ghi nhận vào chi phí để tính lợi nhuận ròng.
          </p>
        </div>
        <button className="primary-button compact" onClick={() => setAdding(true)}>
          <Plus size={15} /> Tạo mã khuyến mãi
        </button>
      </div>
      <div className="filter-bar">
        <SearchControl value={search} onChange={setSearch} placeholder="Tìm mã hoặc tên khuyến mãi..." />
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
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Chương trình</th>
              <th>Giá trị</th>
              <th>Nguồn chi trả</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {filteredPromotions.map((p) => (
              <tr key={p.id}>
                <td>
                  <strong className="mono">{p.code}</strong>
                </td>
                <td>{p.name}</td>
                <td className="tabular">{p.type === "PERCENTAGE" ? `${p.value}%` : money(p.value)}</td>
                <td>
                  {p.sponsorType === "PLATFORM"
                    ? "Nền tảng"
                    : p.sponsorType === "PARTNER"
                      ? "Chủ xe"
                      : "Đồng tài trợ"}{" "}
                  ({Math.round(Number(p.platformShareRate) * 100)}% sàn)
                </td>
                <td>
                  <StatusBadge tone={p.isActive ? "success" : "neutral"}>
                    {p.isActive ? "Đang chạy" : "Tắt"}
                  </StatusBadge>
                </td>
              </tr>
            ))}
            {resource.data && filteredPromotions.length === 0 && (
              <tr className="empty-table-row">
                <td colSpan={5}>Không tìm thấy chương trình khuyến mãi phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {adding && (
        <Modal title="Tạo mã khuyến mãi" close={() => setAdding(false)}>
          <form className="live-form" onSubmit={save}>
            <div className="coordinate-fields">
              <label>
                Mã khuyến mãi
                <input name="code" required placeholder="VD: SUMMER20" />
              </label>
              <label>
                Tên chương trình
                <input name="name" required placeholder="Ưu đãi mùa hè" />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Loại giảm giá
                <select name="type" defaultValue="PERCENTAGE">
                  <option value="PERCENTAGE">Phần trăm (%)</option>
                  <option value="FIXED_AMOUNT">Số tiền (đ)</option>
                </select>
              </label>
              <label>
                Giá trị
                <input name="value" type="number" required defaultValue={10} />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Nguồn tài trợ
                <select name="sponsorType" defaultValue="PLATFORM">
                  <option value="PLATFORM">Sàn trợ giá 100%</option>
                  <option value="SPLIT">Đồng tài trợ (Sàn & Chủ xe)</option>
                  <option value="PARTNER">Chủ xe tài trợ</option>
                </select>
              </label>
              <label>
                Tỷ lệ sàn chịu (0 - 1)
                <input name="platformShareRate" type="number" step="0.1" min={0} max={1} defaultValue={1} />
              </label>
            </div>
            <div className="coordinate-fields">
              <label>
                Giảm tối đa (đ)
                <input name="maxDiscount" type="number" placeholder="Không giới hạn" />
              </label>
              <label>
                Đơn tối thiểu (đ)
                <input name="minOrderAmount" type="number" defaultValue={500000} />
              </label>
            </div>
            <button className="primary-button">Lưu khuyến mãi</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
