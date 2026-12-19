import { useState } from "react";

import { Feedback, Pager } from "../LiveUI";

import { StatusBadge, statusTone } from "../StatusBadge";
import { mutate } from "../../services/api";
import { useResource } from "../../services/live";

import { date, labels, type Page } from "../../types";

function Badge({ status }: { status: string }) {
  return <StatusBadge tone={statusTone(status)}>{labels[status] ?? status}</StatusBadge>;
}

export function SafetyQueue() {
  const [page, setPage] = useState(1);
  const resource = useResource<
    Page<{ id: string; status: string; message?: string; createdAt: string; user: { fullName: string } }>
  >(`/safety/sos?page=${page}&limit=10`);
  const [error, setError] = useState("");
  const [notice, notify] = useState("");
  const [busy, setBusy] = useState(false);
  async function update(id: string, status: string) {
    setBusy(true);
    setError("");
    notify("");
    try {
      await mutate(`/safety/sos/${id}`, { status }, "PATCH");
      notify("Đã cập nhật trạng thái.");
      await resource.reload();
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
          <h2>Danh sách cảnh báo khẩn cấp (SOS)</h2>
          <p className="muted-copy">Tiếp nhận và xử lý tín hiệu khẩn cấp từ khách hàng hoặc tài xế.</p>
        </div>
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
              <th>Thời gian</th>
              <th>Người gửi</th>
              <th>Nội dung</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((item) => (
              <tr key={item.id}>
                <td>{date(item.createdAt)}</td>
                <td>{item.user.fullName}</td>
                <td>{item.message}</td>
                <td>
                  <Badge status={item.status} />
                </td>
                <td>
                  <div className="dual-actions">
                    {item.status === "ACTIVE" && (
                      <button
                        disabled={busy}
                        className="secondary-button compact"
                        onClick={() => void update(item.id, "ACKNOWLEDGED")}
                      >
                        Tiếp nhận
                      </button>
                    )}
                    {item.status !== "RESOLVED" && (
                      <button
                        disabled={busy}
                        className="primary-button compact"
                        onClick={() => void update(item.id, "RESOLVED")}
                      >
                        Đóng cảnh báo
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!resource.data?.items.length && !resource.loading && (
              <tr className="empty-table-row">
                <td colSpan={5}>Chưa có cảnh báo khẩn cấp (SOS) nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} itemLabel="cảnh báo" change={setPage} />
    </section>
  );
}

type Ticket = {
  id: string;
  ticketNo: string;
  subject: string;
  description: string;
  status: string;
  priority: string;
  resolution?: string;
  assignedTo?: { fullName: string } | null;
};
const priorities: Record<string, string> = {
  LOW: "Thấp",
  MEDIUM: "Trung bình",
  HIGH: "Cao",
  URGENT: "Khẩn cấp"
};
export function SupportQueue() {
  const [page, setPage] = useState(1);
  const [ratingsOnly, setRatingsOnly] = useState(false);
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState("");
  const [resolution, setResolution] = useState("");
  const resource = useResource<Page<Ticket>>(
    "/admin/support/tickets?page=" +
      page +
      "&limit=10" +
      (ratingsOnly ? "&source=rating" : "") +
      (status ? "&status=" + status : "")
  );
  const [error, setError] = useState("");
  const [notice, notify] = useState("");
  const [busy, setBusy] = useState(false);
  async function update(ticket: Ticket, next: string) {
    setBusy(true);
    setError("");
    notify("");
    try {
      await mutate(
        "/admin/support/tickets/" + ticket.id,
        {
          status: next,
          ...(next === "RESOLVED" && ticket.ticketNo.startsWith("DG-")
            ? { resolution: resolution.trim() }
            : {})
        },
        "PATCH"
      );
      notify(next === "IN_PROGRESS" ? "Đã tiếp nhận phản hồi." : "Đã cập nhật kết quả xử lý.");
      setEditing("");
      setResolution("");
      await resource.reload();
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
          <h2>Danh sách yêu cầu hỗ trợ</h2>
          <p className="muted-copy">
            Đánh giá 1–2 sao được ưu tiên cao. Đánh giá 3 sao được ưu tiên trung bình.
          </p>
        </div>
      </div>
      <div className="filter-bar">
        <label className="check-label">
          <input
            type="checkbox"
            checked={ratingsOnly}
            onChange={(e) => {
              setRatingsOnly(e.target.checked);
              setPage(1);
            }}
          />
          Chỉ xem phản hồi sau chuyến
        </label>
        <select
          aria-label="Trạng thái yêu cầu"
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          {["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map((k) => (
            <option value={k} key={k}>
              {labels[k] ?? k}
            </option>
          ))}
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
              <th>Mã và ưu tiên</th>
              <th>Nội dung</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((t) => {
              const rating = t.ticketNo.startsWith("DG-");
              return (
                <tr key={t.id}>
                  <td>
                    <div className="mono max-w-36 break-all whitespace-normal">{t.ticketNo}</div>
                    <strong>{priorities[t.priority]}</strong>
                  </td>
                  <td>
                    <strong>{t.subject}</strong>
                    <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxWidth: 410 }}>
                      {t.description}
                    </p>
                    {t.resolution && (
                      <p className="mt-2 whitespace-pre-wrap break-words">Kết quả xử lý — {t.resolution}</p>
                    )}
                  </td>
                  <td>
                    <Badge status={t.status} />
                    <p>{t.assignedTo?.fullName}</p>
                  </td>
                  <td>
                    {t.ticketNo.startsWith("TK-DSP-") ? (
                      <span>Xử lý tại mục Tranh chấp</span>
                    ) : (
                      !["RESOLVED", "CLOSED"].includes(t.status) && (
                        <div className="space-y-2">
                          {rating && t.status === "OPEN" && (
                            <button
                              className="secondary-button"
                              disabled={busy}
                              onClick={() => void update(t, "IN_PROGRESS")}
                            >
                              Tiếp nhận
                            </button>
                          )}
                          {editing === t.id ? (
                            <form
                              className="live-form min-w-48"
                              onSubmit={(e) => {
                                e.preventDefault();
                                void update(t, "RESOLVED");
                              }}
                            >
                              <label>
                                Kết quả gửi khách
                                <textarea
                                  required
                                  minLength={3}
                                  maxLength={5000}
                                  value={resolution}
                                  onChange={(e) => setResolution(e.target.value)}
                                />
                              </label>
                              <button
                                className="primary-button compact"
                                disabled={busy || resolution.trim().length < 3}
                              >
                                Gửi kết quả
                              </button>
                              <button type="button" onClick={() => setEditing("")}>
                                Hủy
                              </button>
                            </form>
                          ) : (
                            <button
                              className="primary-button compact"
                              disabled={busy}
                              onClick={() => {
                                if (rating) {
                                  setEditing(t.id);
                                  setResolution("");
                                } else void update(t, "RESOLVED");
                              }}
                            >
                              {rating ? "Nhập kết quả" : "Đánh dấu đã xử lý"}
                            </button>
                          )}
                        </div>
                      )
                    )}
                  </td>
                </tr>
              );
            })}
            {!resource.data?.items.length && (
              <tr className="empty-table-row">
                <td colSpan={4}>Chưa có yêu cầu hỗ trợ nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} itemLabel="yêu cầu" change={setPage} />
    </section>
  );
}
