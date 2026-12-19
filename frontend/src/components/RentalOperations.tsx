import { EvidencePhoto, uploadFile } from "./Evidence";
import { RentalLegs, type Leg } from "./RentalLegs";
type Reading = { km: number; fuel: number };
type Transfer = { location: string; incoming: Reading; outgoing: Reading };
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
  payload: { oldVehicle?: string; newVehicle?: string; handover?: Transfer };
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
  const data = useResource<{
    items: Operation[];
    isCustomer: boolean;
    status: string;
    canReplace: boolean;
    legs: Leg[];
  }>(`/rentals/${rentalId}/operations`);
  const swapping = data.data?.status === "IN_RENTAL";
  const pending = data.data?.items.some(
    (item) => item.kind === "VEHICLE_CHANGE" && item.status === "PENDING"
  );
  const [reason, setReason] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [contactConfirmed, setContactConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function act(path: string, body: object, form?: FormData) {
    setBusy(true);
    setNotice("");
    try {
      if (form) {
        const reading = async (stage: string) => ({
          km: Number(form.get(stage + "Km")),
          fuel: Number(form.get(stage + "Fuel")),
          photo: await uploadFile(
            "/admin/rentals/" + rentalId + "/photos/" + stage,
            form.get(stage + "Photo") as File
          )
        });
        body = {
          ...body,
          handover: {
            location: String(form.get("location")).trim(),
            outgoing: await reading("SWAP_OUT"),
            incoming: await reading("SWAP_IN")
          }
        };
      }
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
      <RentalLegs legs={data.data?.legs} />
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
          {["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(data.data?.status ?? "") && (
            <>
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={contactConfirmed}
                  onChange={(e) => setContactConfirmed(e.target.checked)}
                />
                Đã liên hệ và xác minh khách không đến nhận xe
              </label>
              <p>
                Chỉ hủy sau giờ nhận ít nhất 60 phút, khi chưa bàn giao. Không thu phí phạt; giải phóng tiền
                giữ hoặc tạo yêu cầu hoàn tiền theo phương thức thanh toán.
              </p>
              <button
                className="secondary-button"
                disabled={busy || !contactConfirmed || reason.trim().length < 10}
                onClick={() => void act(`/admin/rentals/${rentalId}/no-show`, { reason, contactConfirmed })}
              >
                Xác nhận không đến và hủy đơn
              </button>
            </>
          )}
          {data.data?.canReplace && !pending && (
            <>
              <ResourcePicker
                kind="vehicle"
                label="Xe đề nghị thay thế"
                value={vehicleId}
                change={setVehicleId}
              />
              {swapping ? (
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act(
                      "/admin/rentals/" + rentalId + "/replacement",
                      { vehicleId, reason },
                      new FormData(e.currentTarget)
                    );
                  }}
                >
                  <h4 className="font-bold">Biên bản đổi xe giữa chuyến</h4>
                  <p className="text-sm">
                    Chỉ lập tại điểm bàn giao. Khách kiểm tra hai xe và xác nhận để bắt đầu chặng mới. Xe thay
                    thế chưa được giữ lịch khi đang chờ.
                  </p>
                  <label className="block">
                    Điểm đổi xe
                    <input className="input w-full" name="location" minLength={3} required maxLength={255} />
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {["SWAP_OUT", "SWAP_IN"].map((stage) => (
                      <fieldset key={stage} className="min-w-0 space-y-2 rounded-xl border p-3">
                        <legend className="font-semibold">
                          {stage === "SWAP_OUT" ? "Xe trả lại" : "Xe nhận mới"}
                        </legend>
                        <label className="block">
                          Đồng hồ (km)
                          <input
                            type="number"
                            required
                            className="input w-full"
                            name={stage + "Km"}
                            min={0}
                            max={2000000}
                          />
                        </label>
                        <label className="block">
                          Nhiên liệu hoặc pin (%)
                          <input
                            type="number"
                            required
                            className="input w-full"
                            name={stage + "Fuel"}
                            min={0}
                            max={100}
                          />
                        </label>
                        <label className="block">
                          Ảnh hiện trạng và đồng hồ
                          <input
                            className="w-full"
                            required
                            type="file"
                            name={stage + "Photo"}
                            accept="image/png,image/jpeg"
                          />
                        </label>
                      </fieldset>
                    ))}
                  </div>
                  <button
                    className="primary-button"
                    disabled={busy || !vehicleId || reason.trim().length < 10}
                  >
                    {busy ? "Đang gửi…" : "Gửi biên bản đổi xe"}
                  </button>
                </form>
              ) : (
                <>
                  <p>
                    Đổi trước giờ nhận khi chưa bàn giao. Xe cùng chủ và loại, giữ nguyên giá, tiền cọc và
                    điểm giao nhận. Đề nghị có hạn tối đa 60 phút và chưa giữ lịch xe thay thế.
                  </p>
                  <button
                    className="secondary-button"
                    disabled={busy || !vehicleId || reason.trim().length < 10}
                    onClick={() =>
                      void act("/admin/rentals/" + rentalId + "/replacement", { vehicleId, reason })
                    }
                  >
                    Gửi đề nghị đổi xe
                  </button>
                </>
              )}
            </>
          )}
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
          {item.payload?.handover && (
            <div className="space-y-2">
              <p>Điểm đổi xe · {item.payload.handover.location}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {(["outgoing", "incoming"] as const).map((side) => (
                  <div key={side}>
                    <strong>{side === "outgoing" ? "Xe trả lại" : "Xe nhận mới"}</strong>
                    <p>
                      {item.payload.handover![side].km} km · Nhiên liệu hoặc pin{" "}
                      {item.payload.handover![side].fuel}%
                    </p>
                    <EvidencePhoto
                      rentalId={rentalId}
                      photoId={item.id + "-" + side}
                      label={side === "outgoing" ? "Ảnh xe trả lại" : "Ảnh xe nhận mới"}
                    />
                  </div>
                ))}
              </div>
              {item.status === "PENDING" && (
                <p>
                  Chỉ đồng ý khi đã nhận đúng xe và kiểm tra chỉ số. Chặng mới bắt đầu khi bạn đồng ý. Tiền
                  thuê và tiền cọc không tăng.
                </p>
              )}
            </div>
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
