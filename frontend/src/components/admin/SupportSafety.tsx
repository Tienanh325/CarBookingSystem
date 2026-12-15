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
  async function update(id: string, status: string) {
    try {
      await mutate(`/safety/sos/${id}`, { status }, "PATCH");
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Trung tâm Cảnh báo SOS</h2>
          <p className="muted-copy">Tiếp nhận và xử lý tín hiệu khẩn cấp từ khách hàng hoặc tài xế.</p>
        </div>
      </div>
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
                        className="secondary-button compact"
                        onClick={() => void update(item.id, "ACKNOWLEDGED")}
                      >
                        Tiếp nhận
                      </button>
                    )}
                    {item.status !== "RESOLVED" && (
                      <button
                        className="primary-button compact"
                        onClick={() => void update(item.id, "RESOLVED")}
                      >
                        Đóng SOS
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!resource.data?.items.length && !resource.loading && (
              <tr className="empty-table-row">
                <td colSpan={5}>Chưa có cảnh báo SOS nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} itemLabel="cảnh báo" change={setPage} />
    </section>
  );
}

export function SupportQueue() {
  const [page, setPage] = useState(1);
  const resource = useResource<Page<{ id: string; ticketNo: string; subject: string; status: string }>>(
    `/admin/support/tickets?page=${page}&limit=10`
  );
  const [error, setError] = useState("");
  async function closeTicket(id: string) {
    try {
      await mutate(`/admin/support/tickets/${id}`, { status: "RESOLVED" }, "PATCH");
      await resource.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section className="data-panel">
      <div className="data-panel-heading">
        <div>
          <h2>Hàng đợi Ticket Hỗ trợ</h2>
          <p className="muted-copy">Xử lý yêu cầu hỗ trợ, sự cố kỹ thuật hoặc khiếu nại dịch vụ.</p>
        </div>
      </div>
      <Feedback error={error || resource.error} loading={resource.loading} />
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Chủ đề</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {resource.data?.items.map((t) => (
              <tr key={t.id}>
                <td className="mono">{t.ticketNo}</td>
                <td>{t.subject}</td>
                <td>
                  <Badge status={t.status} />
                </td>
                <td>
                  {t.status !== "RESOLVED" && (
                    <button className="primary-button compact" onClick={() => void closeTicket(t.id)}>
                      Đánh dấu đã xử lý
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!resource.data?.items.length && !resource.loading && (
              <tr className="empty-table-row">
                <td colSpan={4}>Chưa có ticket hỗ trợ nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={resource.data?.total ?? 0} itemLabel="ticket" change={setPage} />
    </section>
  );
}
