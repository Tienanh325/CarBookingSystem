import { useState, type FormEvent } from "react";
import { Download } from "lucide-react";

import { Modal, ConfirmReasonModal, Feedback, Pager, SearchControl } from "../LiveUI";

import { StatusBadge, statusTone } from "../StatusBadge";
import { downloadFile, mutate } from "../../services/api";
import { useResource } from "../../services/live";

import {
  date,
  labels,
  money,
  type Page,
  type ReconciliationItem,
  type ReconciliationRun,
  type RefundRequest,
  type Withdrawal
} from "../../types";

function vietnamToday() {
  return new Date(Date.now() + 7 * 60 * 60_000).toISOString().slice(0, 10);
}

function Badge({ status }: { status: string }) {
  return <StatusBadge tone={statusTone(status)}>{labels[status] ?? status}</StatusBadge>;
}

export function WithdrawalView() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectItem, setRejectItem] = useState<Withdrawal | null>(null);
  const [approval, ask] = useState<Withdrawal | null>(null);
  const [notice, notify] = useState("");
  const params = new URLSearchParams({ status, page: String(page), limit: "10" });
  if (search.trim()) params.set("search", search.trim());
  const resource = useResource<Page<Withdrawal>>(`/admin/withdrawals?${params}`);
  async function review(item: Withdrawal, approve: boolean, reason?: string) {
    notify("");
    setBusy(true);
    setError("");
    try {
      await mutate(
        `/admin/withdrawals/${item.id}/${approve ? "approve" : "reject"}`,
        approve ? {} : { reason }
      );
      notify(
        approve
          ? "Đã duyệt yêu cầu " + money(item.amount) + "."
          : "Đã từ chối yêu cầu " + money(item.amount) + "."
      );
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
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
          placeholder="Tìm chủ xe, tài xế, SĐT hoặc số TK..."
        />
        <select
          className="select-control"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả</option>
          <option value="PENDING">Chờ duyệt</option>
          <option value="APPROVED">Đã duyệt</option>
          <option value="REJECTED">Từ chối</option>
        </select>
      </div>
      {notice && (
        <p className="inline-success" role="status">
          {notice}
        </p>
      )}
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Người nhận</th>
              <th>Ngân hàng</th>
              <th>Số tiền</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>
                    {item.payeeType === "OWNER" ? "Chủ xe: " : "Tài xế: "}
                    {item.owner?.user?.fullName ?? item.driver?.user.fullName ?? item.accountName}
                  </strong>
                  <small className="record-id">{date(item.createdAt)}</small>
                </td>
                <td>
                  {item.bankCode} · <span className="mono">{item.accountNumber}</span>
                </td>
                <td className="tabular">
                  <strong>{money(item.amount)}</strong>
                </td>
                <td>
                  <Badge status={item.status} />
                </td>
                <td>
                  {item.status === "PENDING" && (
                    <div className="dual-actions">
                      <button className="primary-button compact" disabled={busy} onClick={() => ask(item)}>
                        Duyệt
                      </button>
                      <button
                        className="secondary-button compact danger-text"
                        disabled={busy}
                        onClick={() => setRejectItem(item)}
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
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
      {approval && (
        <Modal
          title="Xác nhận duyệt yêu cầu"
          close={() => {
            if (!busy) ask(null);
          }}
        >
          <p>
            {"Rút tiền cho " + approval.accountName} · {money(approval.amount)}
          </p>
          <button
            className="primary-button"
            disabled={busy}
            onClick={async () => {
              await review(approval, true);
              ask(null);
            }}
          >
            Xác nhận duyệt
          </button>
          <button className="secondary-button" disabled={busy} onClick={() => ask(null)}>
            Quay lại
          </button>
        </Modal>
      )}
      {rejectItem && (
        <ConfirmReasonModal
          title="Từ chối lệnh rút tiền"
          label="Lý do từ chối"
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectItem(null)}
          onConfirm={async (reason) => {
            await review(rejectItem, false, reason);
            setRejectItem(null);
          }}
        />
      )}
    </section>
  );
}

export function RefundView() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectItem, setRejectItem] = useState<RefundRequest | null>(null);
  const [approval, ask] = useState<RefundRequest | null>(null);
  const [notice, notify] = useState("");
  const params = new URLSearchParams({ status, page: String(page), limit: "10" });
  if (search.trim()) params.set("search", search.trim());
  const resource = useResource<Page<RefundRequest>>(`/admin/refunds?${params}`);
  async function review(item: RefundRequest, approve: boolean, reason?: string) {
    notify("");
    setBusy(true);
    setError("");
    try {
      await mutate(`/admin/refunds/${item.id}/${approve ? "approve" : "reject"}`, approve ? {} : { reason });
      notify(
        approve
          ? "Đã duyệt yêu cầu " + money(item.amount) + "."
          : "Đã từ chối yêu cầu " + money(item.amount) + "."
      );
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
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
          placeholder="Tìm khách hàng, SĐT hoặc mã đơn..."
        />
        <select
          className="select-control"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả</option>
          <option value="PENDING">Chờ duyệt</option>
          <option value="APPROVED">Đã duyệt</option>
          <option value="REJECTED">Từ chối</option>
        </select>
      </div>
      {notice && (
        <p className="inline-success" role="status">
          {notice}
        </p>
      )}
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Khách hàng & Đơn</th>
              <th>Lý do</th>
              <th>Số tiền</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.payment.customer.fullName}</strong>
                  <small className="record-id mono">
                    {item.payment.rental?.bookingCode ?? item.payment.rentalId}
                  </small>
                </td>
                <td>{item.reason}</td>
                <td className="tabular">
                  <strong>{money(item.amount)}</strong>
                </td>
                <td>
                  <Badge status={item.status} />
                </td>
                <td>
                  {item.status === "PENDING" && (
                    <div className="dual-actions">
                      <button className="primary-button compact" disabled={busy} onClick={() => ask(item)}>
                        Duyệt
                      </button>
                      <button
                        className="secondary-button compact danger-text"
                        disabled={busy}
                        onClick={() => setRejectItem(item)}
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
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
      {approval && (
        <Modal
          title="Xác nhận duyệt yêu cầu"
          close={() => {
            if (!busy) ask(null);
          }}
        >
          <p>
            {"Hoàn tiền cho " + approval.payment.customer.fullName} · {money(approval.amount)}
          </p>
          <button
            className="primary-button"
            disabled={busy}
            onClick={async () => {
              await review(approval, true);
              ask(null);
            }}
          >
            Xác nhận duyệt
          </button>
          <button className="secondary-button" disabled={busy} onClick={() => ask(null)}>
            Quay lại
          </button>
        </Modal>
      )}
      {rejectItem && (
        <ConfirmReasonModal
          title="Từ chối yêu cầu hoàn tiền / hoàn cọc"
          label="Lý do từ chối"
          confirmLabel="Xác nhận từ chối"
          danger
          busy={busy}
          close={() => setRejectItem(null)}
          onConfirm={async (reason) => {
            await review(rejectItem, false, reason);
            setRejectItem(null);
          }}
        />
      )}
    </section>
  );
}

export function ReconciliationView() {
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resolving, setResolving] = useState<{
    item: ReconciliationItem;
    action: "MATCH" | "REFUND" | "IGNORE";
  } | null>(null);
  const items = useResource<Page<ReconciliationItem>>(`/admin/reconciliation/items?page=${page}&limit=10`);
  const runs = useResource<Page<ReconciliationRun>>("/admin/reconciliation/runs?limit=3");

  async function resolve(item: ReconciliationItem, action: "MATCH" | "REFUND" | "IGNORE", note: string) {
    setBusy(true);
    setError("");
    try {
      await mutate(`/admin/reconciliation/items/${item.id}/resolve`, { action, note });
      await items.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Đối soát Giao dịch VietQR</h2>
          <p className="muted-copy">So khớp sao kê ngân hàng với mã thanh toán & nạp ví.</p>
        </div>
        <button
          className="primary-button compact"
          onClick={() =>
            void mutate("/admin/reconciliation/run").then(() => Promise.all([items.reload(), runs.reload()]))
          }
        >
          Chạy đối soát VietQR
        </button>
      </div>
      <Feedback error={error || items.error} loading={items.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mã giao dịch hoặc mã tham chiếu</th>
              <th>Số tiền / Kỳ vọng</th>
              <th>Phân loại</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {items.data?.items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong className="mono">{item.providerTransactionId}</strong>
                  <small className="record-id mono">{item.paymentReference}</small>
                </td>
                <td className="tabular">
                  {money(item.amount)} / {money(item.expectedAmount ?? 0)}
                </td>
                <td>
                  <Badge status={item.classification} />
                </td>
                <td>
                  <Badge status={item.reconciliationStatus} />
                </td>
                <td>
                  {item.reconciliationStatus === "REVIEW_REQUIRED" && (
                    <div className="dual-actions">
                      <button
                        className="primary-button compact"
                        onClick={() => setResolving({ item, action: "MATCH" })}
                      >
                        Khớp tay
                      </button>
                      <button
                        className="secondary-button compact"
                        onClick={() => setResolving({ item, action: "IGNORE" })}
                      >
                        Bỏ qua
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={items.data?.total ?? 0} change={setPage} />
      {resolving && (
        <ConfirmReasonModal
          title={resolving.action === "MATCH" ? "Khớp giao dịch thủ công" : "Bỏ qua chênh lệch đối soát"}
          label="Ghi chú xử lý đối soát"
          confirmLabel="Xác nhận xử lý"
          busy={busy}
          close={() => setResolving(null)}
          onConfirm={async (note) => {
            await resolve(resolving.item, resolving.action, note);
            setResolving(null);
          }}
        />
      )}
    </section>
  );
}

export function FinanceReportView() {
  const [period, setPeriod] = useState<"day" | "month">("day");
  const [reportDate, setReportDate] = useState(vietnamToday);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function download(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const value = period === "month" ? reportDate.slice(0, 7) : reportDate;
      const file = await downloadFile(
        `/admin/reports/finance.csv?${new URLSearchParams({ period, date: value })}`
      );
      const url = URL.createObjectURL(file.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface-card" style={{ maxWidth: 620 }}>
      <span className="eyebrow">Xuất dữ liệu kế toán</span>
      <h2 style={{ fontSize: 18, fontWeight: 750, marginTop: 4 }}>
        Xuất báo cáo Tài chính, Thuế & Chi phí (CSV)
      </h2>
      <p className="muted-copy" style={{ marginTop: 6 }}>
        Báo cáo gồm 16 chỉ tiêu về giá trị đơn thuê, tiền cọc, doanh thu, thuế, chi phí và lợi nhuận.
      </p>
      <form className="live-form" onSubmit={download}>
        <div className="coordinate-fields">
          <label>
            Kỳ báo cáo
            <select value={period} onChange={(e) => setPeriod(e.target.value as "day" | "month")}>
              <option value="day">Theo ngày</option>
              <option value="month">Theo tháng</option>
            </select>
          </label>
          <label>
            Chọn ngày / tháng
            <input
              type={period === "month" ? "month" : "date"}
              value={period === "month" ? reportDate.slice(0, 7) : reportDate}
              onChange={(e) => setReportDate(period === "month" ? `${e.target.value}-01` : e.target.value)}
              required
            />
          </label>
        </div>
        <Feedback error={error} />
        <button className="primary-button" disabled={busy}>
          <Download size={16} /> Tải báo cáo CSV
        </button>
      </form>
    </section>
  );
}
