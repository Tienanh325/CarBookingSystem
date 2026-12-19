import { useState } from "react";
import { apiRequest, mutate } from "../../services/api";
import { useResource } from "../../services/live";
import { money } from "../../types";
import { Feedback } from "../LiveUI";
import { fineDate, actions, parties, stages, uploadFine, type Dossier, type Send } from "./model";
import { NewFine, Review, Respond, Reconcile } from "./FineForms";

export function FinePanel({
  rentalId,
  focus,
  changed
}: {
  rentalId: string;
  focus?: string;
  changed?: () => void;
}) {
  const path = "/rentals/" + rentalId + "/fines";
  const { data, error, loading, reload } = useResource<Dossier>(path);
  const [busy, run] = useState(false);
  const [notice, set] = useState("");
  const [failure, fail] = useState("");
  const sendFor =
    (id?: string): Send =>
    async (endpoint, body, file, stage) => {
      if (busy) return false;
      fail("");
      set("");
      run(true);
      try {
        const upload = file && stage ? await uploadFine(rentalId, file, stage) : undefined;
        const url = !id ? path : (endpoint === "respond" ? "" : "/admin") + path + "/" + id + "/" + endpoint;
        const result = await mutate<{ status: string }>(url, { ...body, upload });
        set("Đã ghi nhận. " + stages[result.status] + ".");
        await reload();
        changed?.();
        return true;
      } catch (e) {
        fail((e as Error).message);
        return false;
      } finally {
        run(false);
      }
    };
  async function view(id: string) {
    fail("");
    try {
      const { url } = await apiRequest<{ url: string }>(path + "?fileId=" + id);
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
    <section
      aria-label="Hồ sơ phạt nguội"
      className="min-w-0 space-y-3 rounded-2xl border p-4 text-sm bg-white text-slate-900 break-words"
    >
      <div className="flex justify-between items-center gap-2">
        <h3 className="font-bold text-base">Phạt nguội {data && "· " + data.bookingCode}</h3>
        <button type="button" className="underline" disabled={busy} onClick={() => void reload()}>
          Tải lại
        </button>
      </div>
      <Feedback loading={loading} error={error} />
      {data && (
        <>
          <div className="rounded-xl bg-slate-50 p-3">
            <strong>{data.rentalMode === "WITH_DRIVER" ? "Thuê có tài xế" : "Thuê tự lái"}</strong>
            {data.legs.length ? (
              data.legs.map((l) => (
                <p key={l.sequence}>
                  Chặng {l.sequence} · {l.vehicleLabel} · {fineDate(l.startAt)} – {fineDate(l.endAt)}
                </p>
              ))
            ) : (
              <p>
                {data.plateNumber}{" "}
                {data.actualStartAt &&
                  data.actualReturnAt &&
                  "· " + fineDate(data.actualStartAt) + " – " + fineDate(data.actualReturnAt)}
              </p>
            )}
            <p>
              Thời gian hiển thị theo giờ Việt Nam. Khoản sau chuyến được đối soát riêng. Hóa đơn và tiền cọc
              đã quyết toán giữ nguyên.
            </p>
          </div>
          {data.canOpen && !focus && (
            <fieldset disabled={busy} className="min-w-0">
              <NewFine data={data} send={sendFor()} />
            </fieldset>
          )}
          {data.items.length === 0 && <p>Đơn chưa có hồ sơ phạt nguội.</p>}
          {data.items
            .filter((f) => !focus || f.id === focus)
            .map((f) => {
              const props = { fine: f, data, send: sendFor(f.id) };
              return (
                <article key={f.id + "-" + f.version} className="border-t pt-3 space-y-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>Số {f.noticeNo}</strong>
                    <span className="font-semibold text-teal-800">{stages[f.status]}</span>
                  </div>
                  <p>
                    {f.issuer} · {f.plateNumber} {f.legSequence && "· Chặng " + f.legSequence}
                  </p>
                  <p>
                    {fineDate(f.occurredAt)} · {f.location}
                  </p>
                  <p className="whitespace-pre-wrap">{f.violation}</p>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p>Theo thông báo · {money(f.amount)}</p>
                    {f.responsible && (
                      <p>
                        {parties[f.responsible]} → {parties[f.payee!]}
                      </p>
                    )}
                    {f.dueAmount != null && (
                      <strong>
                        {f.status === "SETTLED"
                          ? "Đã đối soát"
                          : f.status === "DISMISSED"
                            ? "Truy thu"
                            : "Theo kết luận"}{" "}
                        · {money(f.dueAmount)}
                      </strong>
                    )}
                    {f.status === "APPEALED" && <p>Đang tạm dừng thu tiền để xem xét khiếu nại.</p>}
                    {f.status === "PAYMENT_REVIEW" && <p>Chờ kiểm tra biên lai. Không nộp thêm tiền.</p>}
                    {f.settledAt && (
                      <p>
                        {f.paymentMethod === "WALLET" ? "Ví GoRent" : "Ngoài ví"} · {fineDate(f.settledAt)}
                      </p>
                    )}
                    {(f.customerLedgerId || f.ownerLedgerId) && (
                      <p>Mã ghi sổ ví · {f.customerLedgerId ?? f.ownerLedgerId}</p>
                    )}
                  </div>
                  <h4 className="font-semibold">Chứng từ và lịch sử xử lý</h4>
                  {f.events.map((event) => (
                    <div key={event.id} className="border-l-2 border-teal-500 pl-3">
                      <strong>
                        {actions[event.action]} · {parties[event.role]}
                      </strong>
                      <p className="text-xs text-slate-600">{fineDate(event.createdAt)}</p>
                      {event.action === "ASSIGN" && (
                        <p>
                          {parties[event.responsible!]} → {parties[event.payee!]} · {money(event.amount)}
                        </p>
                      )}
                      {event.action !== "OPEN" && <p className="whitespace-pre-wrap">{event.note}</p>}
                      {event.reference && <p>Mã giao dịch · {event.reference}</p>}
                      {event.hasFile && (
                        <button
                          type="button"
                          className="underline font-medium"
                          onClick={() => void view(event.id)}
                        >
                          {event.action === "OPEN"
                            ? "Xem thông báo gốc"
                            : event.action === "APPEAL"
                              ? "Xem bằng chứng khiếu nại"
                              : event.action === "ASSIGN"
                                ? "Xem chứng từ nộp thay"
                                : "Xem biên lai"}
                        </button>
                      )}
                    </div>
                  ))}
                  <fieldset className="min-w-0 space-y-3" disabled={busy || !!error}>
                    <Review {...props} />
                    <Respond {...props} />
                    <Reconcile {...props} />
                  </fieldset>
                </article>
              );
            })}
        </>
      )}
      {busy && <p role="status">Đang xử lý…</p>}
      {notice && (
        <p role="status" className="text-teal-800">
          {notice}
        </p>
      )}
      {failure && (
        <p role="alert" className="text-red-700">
          {failure}
        </p>
      )}
    </section>
  );
}
