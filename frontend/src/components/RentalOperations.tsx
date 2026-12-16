import { useState } from "react";
import { mutate } from "../services/api";
import { useResource } from "../services/live";
import { ResourcePicker } from "./admin/ResourcePicker";

type Operation = {
  id: string;
  rentalId: string;
  kind: string;
  status: string;
  reason: string;
  deadlineAt: string | null;
  resolution: string | null;
  payload: { oldVehicle?: string; newVehicle?: string };
  rental?: { bookingCode: string; status: string };
};
const kinds: Record<string, string> = {
  NO_SHOW: "Không đến nhận xe",
  VEHICLE_CHANGE: "Đề nghị đổi xe",
  RESPONSE_TIMEOUT: "Quá hạn phản hồi"
};
const statuses: Record<string, string> = {
  PENDING: "Chờ xử lý",
  APPROVED: "Đã đồng ý",
  REJECTED: "Đã từ chối",
  EXPIRED: "Hết hiệu lực",
  RESOLVED: "Đã xử lý"
};
export function RentalOperations({ rentalId, canManage = false }: { rentalId: string; canManage?: boolean }) {
  const data = useResource<{ items: Operation[]; isCustomer: boolean }>(`/rentals/${rentalId}/operations`);
  const [reason, setReason] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [contactConfirmed, setContactConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function act(path: string, body: object) {
    setBusy(true);
    setNotice("");
    try {
      await mutate(path, body);
      await data.reload();
      setNotice("Đã ghi nhận xử lý.");
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel space-y-4" aria-label="Xử lý ngoại lệ đơn thuê">
      <h3 className="font-bold">Xử lý ngoại lệ đơn thuê</h3>
      {(notice || data.error) && <p role="alert">{notice || data.error}</p>}
      {data.loading && <p>Đang tải xử lý…</p>}
      {canManage && (
        <>
          <label className="block">
            Lý do / kết quả liên hệ
            <textarea
              aria-label="Lý do xử lý ngoại lệ"
              className="input w-full"
              value={reason}
              maxLength={1000}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={contactConfirmed}
              onChange={(e) => setContactConfirmed(e.target.checked)}
            />
            Đã liên hệ và xác minh khách không đến nhận xe
          </label>
          <p>
            Chỉ hủy sau giờ nhận ít nhất 60 phút, khi chưa bàn giao. Không thu phí phạt; giải phóng tiền giữ
            hoặc tạo yêu cầu hoàn tiền theo phương thức thanh toán.
          </p>
          <button
            className="secondary-button"
            disabled={busy || !contactConfirmed || reason.trim().length < 10}
            onClick={() => void act(`/admin/rentals/${rentalId}/no-show`, { reason, contactConfirmed })}
          >
            Xác nhận không đến và hủy đơn
          </button>
          <ResourcePicker
            kind="vehicle"
            label="Xe đề nghị thay thế"
            value={vehicleId}
            change={setVehicleId}
          />
          <p>
            Đổi trước giờ nhận, chưa có biên bản bàn giao; cùng chủ và loại xe, giữ nguyên giá, tiền giữ và
            điểm giao nhận. Đề nghị có hạn tối đa 60 phút và chưa giữ lịch xe thay thế.
          </p>
          <button
            className="secondary-button"
            disabled={busy || !vehicleId || reason.trim().length < 10}
            onClick={() => void act(`/admin/rentals/${rentalId}/replacement`, { vehicleId, reason })}
          >
            Gửi đề nghị đổi xe
          </button>
        </>
      )}
      {data.data?.items.length === 0 && <p>Chưa có xử lý ngoại lệ.</p>}
      {data.data?.items.map((item) => (
        <article className="border rounded-lg p-3 space-y-2" key={item.id}>
          <h4>
            {kinds[item.kind] ?? item.kind} — {statuses[item.status] ?? item.status}
          </h4>
          <p>{item.reason}</p>
          {item.deadlineAt && (
            <p>
              Hạn phản hồi:{" "}
              {new Date(item.deadlineAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} (UTC+7)
            </p>
          )}
          {item.kind === "VEHICLE_CHANGE" && (
            <p>
              {item.payload.oldVehicle} → {item.payload.newVehicle}. Giữ nguyên giá và điểm giao nhận.
            </p>
          )}
          {item.resolution && <p>{item.resolution}</p>}
          {data.data?.isCustomer && item.kind === "VEHICLE_CHANGE" && item.status === "PENDING" && (
            <div className="flex gap-3">
              <button
                className="primary-button"
                disabled={busy}
                onClick={() =>
                  void act(`/rentals/${rentalId}/operations/${item.id}/respond`, { accept: true })
                }
              >
                Đồng ý đổi xe
              </button>
              <button
                className="secondary-button"
                disabled={busy}
                onClick={() =>
                  void act(`/rentals/${rentalId}/operations/${item.id}/respond`, { accept: false })
                }
              >
                Từ chối đổi xe
              </button>
            </div>
          )}
          {canManage && item.kind === "RESPONSE_TIMEOUT" && item.status === "PENDING" && (
            <button
              className="secondary-button"
              disabled={busy || reason.trim().length < 10}
              onClick={() => void act(`/admin/rentals/${rentalId}/operations/${item.id}/resolve`, { reason })}
            >
              Ghi nhận đã xử lý phản hồi
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
export function OperationQueue({ canManage }: { canManage: boolean }) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState("");
  const queue = useResource<{ items: Operation[]; total: number }>(`/admin/operations/queue?page=${page}`);
  return (
    <section className="panel space-y-3" aria-label="Hàng chờ ngoại lệ">
      <h2 className="font-bold">Hàng chờ ngoại lệ ({queue.data?.total ?? 0})</h2>
      <p>
        Hệ thống kiểm tra mỗi phút. Quá hạn phản hồi cần được liên hệ xử lý; không tự đồng ý hoặc thu phí.
      </p>
      {queue.error && <p role="alert">{queue.error}</p>}
      {queue.data?.items.map((item) => (
        <button
          className="block text-left underline"
          key={item.id}
          onClick={() => setSelected(item.rentalId)}
        >
          {item.rental?.bookingCode} — {kinds[item.kind]} — {item.reason}
        </button>
      ))}
      <div className="flex gap-3">
        <button disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
          Trước
        </button>
        <span>Trang {page}</span>
        <button disabled={page * 20 >= (queue.data?.total ?? 0)} onClick={() => setPage((p) => p + 1)}>
          Sau
        </button>
      </div>
      {selected && (
        <>
          <button onClick={() => setSelected("")}>Đóng xử lý</button>
          <RentalOperations key={selected} rentalId={selected} canManage={canManage} />
        </>
      )}
    </section>
  );
}
