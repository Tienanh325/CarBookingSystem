import { useState } from "react";
import { apiRequest, mutate } from "../services/api";
import { useResource } from "../services/live";
import { date, money, type RentalBooking } from "../types";
import { uploadFile } from "./Evidence";

export const parties: Record<string, string> = {
  CUSTOMER: "Khách thuê",
  OWNER: "Chủ xe",
  DRIVER: "Tài xế",
  PLATFORM: "GoRent",
  SHARED: "Cùng chịu trách nhiệm",
  NONE: "Không bên nào có lỗi",
  ADMIN: "Quản trị viên"
};
type Entry = {
  id: string;
  action: string;
  role?: string;
  note: string;
  createdAt: string;
  hasFile: boolean;
  mimeType?: string;
  responsibility?: string;
  missingResponseReason?: string;
  decisions?: {
    chargeId: string;
    description: string;
    original: number;
    amount: number;
    disputed: boolean;
    note: string;
  }[];
  settlement?: {
    method: string;
    extraCaptured?: number;
    receivable?: number;
    cashReceived?: boolean;
    held: number;
    deducted: number;
    refundable: number;
    extras: number;
    total: number;
  };
};
export type CaseHistory = {
  version: number;
  events: Entry[];
  refunds: {
    id: string;
    status: string;
    amount: string;
    createdAt: string;
    reviewedAt?: string;
    rejectionReason?: string;
  }[];
};
export function hasDispute(rental: RentalBooking) {
  return (
    rental.status === "DISPUTED" ||
    rental.statusLogs?.some((log) => log.toStatus === "DISPUTED" || log.fromStatus === "DISPUTED")
  );
}
export function Timeline({ data, id }: { data: CaseHistory; id: string }) {
  const [error, fail] = useState("");
  async function view(file: string) {
    fail("");
    try {
      const { url } = await apiRequest<{ url: string }>("/rentals/" + id + "/dispute?fileId=" + file);
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <div className="space-y-3 text-sm">
      {!data.events.length && <p>Hồ sơ cũ chưa có giải trình được lưu.</p>}
      {data.events.map((event) => {
        const bill = event.settlement;
        return (
          <article key={event.id} className="border-l-2 border-teal-600 pl-3 space-y-1 break-words">
            <strong>
              {parties[event.role ?? "ADMIN"]} ·{" "}
              {event.action === "RENTAL_DISPUTE_OPENED"
                ? "Mở tranh chấp"
                : event.action === "RENTAL_DISPUTE_RESOLVED"
                  ? "Kết luận"
                  : "Bổ sung bằng chứng"}
            </strong>
            <p>{date(event.createdAt)}</p>
            <p className="whitespace-pre-wrap">{event.note}</p>
            {event.hasFile && (
              <button className="underline font-medium" type="button" onClick={() => void view(event.id)}>
                Xem {event.mimeType === "application/pdf" ? "tài liệu (PDF)" : "ảnh bằng chứng"}
              </button>
            )}
            {event.responsibility && <p>Trách nhiệm · {parties[event.responsibility]}</p>}
            {event.missingResponseReason && (
              <p>Lý do xử lý khi thiếu phản hồi · {event.missingResponseReason}</p>
            )}
            {event.decisions?.map((c) => (
              <p key={c.chargeId}>
                {c.description} · {money(c.original)} → {money(c.amount)}{" "}
                {c.disputed ? "" : "(ngoài tranh chấp)"} {c.note !== event.note && c.note}
              </p>
            ))}
            {bill && (
              <div className="bg-teal-50 rounded-xl p-3 text-teal-950">
                <p>
                  Phí phát sinh {money(bill.extras)} · Tổng sau quyết toán {money(bill.total)}
                </p>
                <p>
                  Cọc đã giữ {money(bill.held)} · Khấu trừ {money(bill.deducted)}
                </p>
                <strong>
                  {bill.method === "WALLET" ? "Cọc đã trả vào ví" : "Cọc cần hoàn"} {money(bill.refundable)}
                </strong>
                {bill.cashReceived && <p>Đã xác nhận thu đủ tiền mặt.</p>}
                {Number(bill.extraCaptured) > 0 && <p>Đã thu thêm từ ví {money(bill.extraCaptured)}</p>}
                {Number(bill.receivable) > 0 && <p>Còn phải thu lúc quyết toán {money(bill.receivable)}</p>}
                {bill.extras > bill.held && <p>Phí ngoài tiền cọc {money(bill.extras - bill.held)}</p>}
              </div>
            )}
          </article>
        );
      })}
      {data.refunds.map((r) => (
        <p key={r.id}>
          Hoàn {money(r.amount)} ·{" "}
          {r.status === "APPROVED" ? "Đã hoàn vào ví" : r.status === "PENDING" ? "Chờ duyệt" : "Từ chối"} ·{" "}
          {date(r.reviewedAt ?? r.createdAt)} {r.rejectionReason}
        </p>
      ))}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function DisputePanel({ rental, readOnly = false }: { rental: RentalBooking; readOnly?: boolean }) {
  const path = "/rentals/" + rental.id + "/dispute";
  const history = useResource<CaseHistory>(path);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [file, choose] = useState<File>();
  const [revision, reset] = useState(0);
  async function submit() {
    setBusy(true);
    fail("");
    try {
      const upload = file ? await uploadFile(path + "/files", file, true) : undefined;
      await mutate(path + "/evidence", { note: note.trim(), upload });
      choose(undefined);
      setNote("");
      reset((n) => n + 1);
      await history.reload();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-2xl border bg-white text-slate-900 p-4">
      <div className="flex justify-between gap-2">
        <h3 className="font-bold">Hồ sơ tranh chấp · {rental.bookingCode}</h3>
        <button type="button" className="underline" onClick={() => void history.reload()}>
          Tải lại hồ sơ
        </button>
      </div>
      {history.data && <Timeline data={history.data} id={rental.id} />}
      {!readOnly &&
        rental.status === "DISPUTED" &&
        history.data &&
        !history.data.events.some((e) => e.action === "RENTAL_DISPUTE_RESOLVED") && (
          <>
            {rental.extraCharges
              ?.filter((c) => c.status === "DISPUTED")
              .map((c) => (
                <p key={c.id}>
                  Đang tranh chấp · {c.description} · {money(c.amount)}
                </p>
              ))}
            <label className="block">
              Giải trình hoặc mô tả bằng chứng
              <textarea
                className="block w-full rounded-xl p-3 border"
                disabled={busy}
                value={note}
                maxLength={1000}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <p className="text-sm">
              Các bên trong đơn và người xử lý sẽ thấy nội dung này. Hãy che thông tin riêng tư. Mỗi lần gửi
              có thể kèm một ảnh JPEG, PNG hoặc tài liệu PDF tối đa 5 MB.
            </p>
            <input
              key={revision}
              aria-label="Tệp bằng chứng"
              type="file"
              className="block max-w-full"
              disabled={busy}
              accept="image/jpeg,image/png,application/pdf"
              onChange={(e) => choose(e.target.files?.[0])}
            />
            <button
              type="button"
              className="primary-button"
              disabled={busy || note.trim().length < 3}
              onClick={() => void submit()}
            >
              {busy ? "Đang gửi…" : "Gửi giải trình"}
            </button>
          </>
        )}
      {(history.error || error) && <p role="alert">{history.error || error}</p>}
    </section>
  );
}
