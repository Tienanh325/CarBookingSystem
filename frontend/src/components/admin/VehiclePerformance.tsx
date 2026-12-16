import { useState } from "react";
import { Pager } from "../LiveUI";
import { downloadFile } from "../../services/api";
import { useResource } from "../../services/live";
import { money, type Page } from "../../types";

type Metrics = {
  trips: number;
  gmv: number;
  revenue: number;
  subsidy: number;
  expenses: number;
  refunds: number;
  profit: number;
  margin: number | null;
};
type Item = Metrics & {
  id: string;
  plateNumber: string;
  brand: string;
  model: string;
  ownershipType: string;
};
type Report = Page<Item> & { summary: Metrics; unassigned: Metrics | null };
function cells(m: Metrics) {
  return (
    <>
      <td>{m.trips}</td>
      {[m.gmv, m.revenue, m.subsidy, m.refunds, m.expenses].map((v, i) => (
        <td key={i}>{money(v)}</td>
      ))}
      <td className={m.profit < 0 ? "text-red-700" : "text-emerald-700"}>{money(m.profit)}</td>
      <td>{m.margin === null ? "—" : m.margin + "%"}</td>
    </>
  );
}
export function VehiclePerformance() {
  const [period, setPeriod] = useState("month");
  const [date, setDate] = useState(() => new Date(Date.now() + 25200000).toISOString().slice(0, 10));
  const [ownership, setOwnership] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path =
    "/admin/reports/vehicles?" +
    new URLSearchParams({
      period,
      date: period === "month" ? date.slice(0, 7) : date,
      ownership,
      search: search.trim(),
      page: String(page)
    });
  const report = useResource<Report>(date ? path : null);
  const data = report.data;
  async function download() {
    setBusy(true);
    setError("");
    try {
      const file = await downloadFile(path + "&format=csv");
      const url = URL.createObjectURL(file.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.filename;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Hiệu quả kinh doanh từng xe" className="surface-card space-y-4 mb-6">
      <div className="flex flex-wrap justify-between gap-3">
        <h2 className="text-xl font-bold">Hiệu quả kinh doanh từng xe</h2>
        <button
          className="primary-button"
          disabled={!date || busy || report.loading || !!report.error}
          onClick={() => void download()}
        >
          Xuất CSV theo xe
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onChange={() => setPage(1)}>
        <label>
          Kỳ báo cáo xe
          <select className="w-full" value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="month">Theo tháng</option>
            <option value="day">Theo ngày</option>
          </select>
        </label>
        <label>
          Thời gian báo cáo xe
          <input
            className="w-full"
            type={period === "month" ? "month" : "date"}
            value={period === "month" ? date.slice(0, 7) : date}
            onChange={(e) =>
              setDate(e.target.value && period === "month" ? e.target.value + "-01" : e.target.value)
            }
          />
        </label>
        <label>
          Nguồn xe
          <select className="w-full" value={ownership} onChange={(e) => setOwnership(e.target.value)}>
            <option value="ALL">Tất cả</option>
            <option value="PLATFORM">Xe sàn</option>
            <option value="PARTNER">Xe đối tác</option>
          </select>
        </label>
        <label>
          Tìm xe trong báo cáo
          <input
            className="w-full"
            placeholder="Biển số, hãng, mẫu xe"
            maxLength={80}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      <p className="text-sm">
        Theo giờ Việt Nam. Lãi vận hành của sàn bằng doanh thu thuần trừ trợ giá, hoàn tiền và chi phí. Biên
        lãi tính trên doanh thu thuần. Xe không có doanh thu hiển thị dấu — ở cột biên lãi.
      </p>
      {(error || report.error) && <p role="alert">{error || report.error}</p>}
      {report.loading ? (
        <p role="status">Đang tổng hợp…</p>
      ) : (
        data &&
        date &&
        !report.error && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ["Xe trong bộ lọc", data.total],
                ["Doanh thu thuần", money(data.summary.revenue)],
                ["Lãi vận hành", money(data.summary.profit)]
              ].map(([label, value]) => (
                <div className="rounded-xl bg-slate-50 p-4" key={label}>
                  <p>{label}</p>
                  <strong className="text-xl">{value}</strong>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap text-right text-sm [&_td]:p-3 [&_th]:p-3">
                <thead>
                  <tr>
                    {[
                      "Xe",
                      "Đơn hoàn tất",
                      "Giá trị đơn",
                      "Thu thuần sàn",
                      "Trợ giá",
                      "Hoàn tiền",
                      "Chi phí",
                      "Lãi vận hành",
                      "Biên lãi"
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((v) => (
                    <tr key={v.id} className="border-t">
                      <th className="text-left">
                        {v.plateNumber}
                        <div className="font-normal">
                          {v.brand} {v.model} · {v.ownershipType === "PLATFORM" ? "Sàn" : "Đối tác"}
                        </div>
                      </th>
                      {cells(v)}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold">
                    <th>Tổng các xe đã lọc</th>
                    {cells(data.summary)}
                  </tr>
                  {data.unassigned && (
                    <tr>
                      <th>Chưa phân bổ</th>
                      {cells(data.unassigned)}
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>
            {!data.total && <p>Không tìm thấy xe phù hợp.</p>}
            {data.unassigned && (
              <p className="text-sm">
                Dòng chưa phân bổ gồm đơn tài xế riêng và các khoản chưa gắn xe, nằm ngoài tổng các xe.
              </p>
            )}
            <Pager
              page={data.page}
              total={data.total}
              pageSize={data.limit}
              change={setPage}
              itemLabel="xe"
            />
          </>
        )
      )}
    </section>
  );
}
