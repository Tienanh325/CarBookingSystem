import { useState } from "react";
import { money } from "../../types";
import { fineDate, parties, field, fileOf, value, type Dossier, type Fine, type Send } from "./model";

function Proof({ label, optional = false }: { label: string; optional?: boolean }) {
  return (
    <label className="block">
      {label}
      <input
        className={field}
        type="file"
        name="file"
        required={!optional}
        accept="image/jpeg,image/png,application/pdf"
      />
      <span className="text-xs text-slate-600">
        Ảnh JPEG, PNG hoặc tài liệu PDF tối đa 5 MB. Che thông tin riêng tư không liên quan.
      </span>
    </label>
  );
}
function Reason({ label = "Lý do xử lý" }: { label?: string }) {
  return (
    <label className="block">
      {label}
      <textarea className={field} name="note" required minLength={5} maxLength={1000} />
    </label>
  );
}
export function NewFine({ data, send }: { data: Dossier; send: Send }) {
  const [show, set] = useState(false);
  if (!data.actualStartAt || !data.actualReturnAt)
    return <p>Chưa đủ mốc nhận và trả xe thực tế để xác minh phạt nguội.</p>;
  return (
    <div className="space-y-3">
      <button type="button" className="secondary-button" aria-expanded={show} onClick={() => set(!show)}>
        {show ? "Đóng biểu mẫu" : "Tiếp nhận thông báo phạt nguội"}
      </button>
      {show && (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const occurredAt = value(f, "occurredAt");
            const result = await send(
              "",
              {
                issuer: value(f, "issuer"),
                noticeNo: value(f, "noticeNo"),
                plateNumber: value(f, "plateNumber"),
                location: value(f, "location"),
                amount: Number(f.get("amount")),
                occurredAt: occurredAt + (occurredAt.length === 16 ? ":00" : "") + "+07:00",
                violation: value(f, "violation")
              },
              fileOf(f),
              "NOTICE"
            );
            if (result) set(false);
          }}
        >
          <p>Kiểm tra đúng xe và thời điểm trước khi gửi. Bước này chưa tạo khoản phải trả.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Số thông báo
              <input className={field} name="noticeNo" required minLength={3} maxLength={100} />
            </label>
            <label>
              Đơn vị phát hành
              <input className={field} name="issuer" required minLength={3} maxLength={180} />
            </label>
            <label>
              Biển số trên thông báo
              <input className={field} name="plateNumber" required minLength={4} maxLength={32} />
            </label>
            <label>
              Thời điểm vi phạm (giờ Việt Nam)
              <input className={field} type="datetime-local" step="1" required name="occurredAt" />
            </label>
            <label>
              Địa điểm vi phạm
              <input className={field} name="location" required minLength={3} maxLength={255} />
            </label>
            <label>
              Tiền phạt (đồng)
              <input className={field} type="number" min={1} max={9999999999} name="amount" required />
            </label>
          </div>
          <label className="block">
            Hành vi vi phạm
            <textarea className={field} name="violation" required minLength={3} maxLength={500} />
          </label>
          <Proof label="Thông báo vi phạm" />
          <button className="primary-button">Gửi hồ sơ xác minh</button>
        </form>
      )}
    </div>
  );
}
type Props = { fine: Fine; data: Dossier; send: Send };
export function Review({ fine: f, data, send }: Props) {
  const [outcome, set] = useState("");
  const [payee, choose] = useState("");
  const decision = ["VERIFY", "APPEALED"].includes(f.status);
  if (!data.manage || !["VERIFY", "NOTIFIED", "APPEALED", "ACCEPTED"].includes(f.status)) return null;
  return (
    <form
      className="space-y-3 border-t pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const common = { version: f.version, note: value(form, "note") };
        void send(
          "review",
          outcome === "DISMISS"
            ? { ...common, action: "DISMISS" }
            : {
                ...common,
                action: "ASSIGN",
                responsible: outcome,
                payee,
                amount: Number(form.get("amount")),
                checked: form.has("checked"),
                priorChargeCheck: value(form, "prior") || undefined
              },
          fileOf(form),
          "ADVANCE"
        );
      }}
    >
      <strong>{f.status === "APPEALED" ? "Giải quyết khiếu nại" : "Xác minh trách nhiệm"}</strong>
      <label className="block">
        Kết luận về trách nhiệm
        <select
          required
          className={field}
          value={outcome}
          onChange={(e) => {
            set(e.target.value);
            choose("");
          }}
        >
          <option value="">Chọn kết luận</option>
          {decision && (
            <>
              <option value="CUSTOMER">Khách thuê</option>
              {data.hasDriver && <option value="DRIVER">Tài xế</option>}
              {data.hasOwner && <option value="OWNER">Chủ xe</option>}
            </>
          )}
          <option value="DISMISS">Đóng hồ sơ, không truy thu</option>
        </select>
      </label>
      {outcome && outcome !== "DISMISS" && (
        <>
          <label className="block">
            Số tiền phải nộp (đồng)
            <input
              type="number"
              className={field}
              name="amount"
              required
              min={1}
              max={Number(f.amount)}
              defaultValue={Number(f.dueAmount ?? f.amount)}
            />
          </label>
          <label className="block">
            Nơi nộp tiền
            <select className={field} value={payee} onChange={(e) => choose(e.target.value)} required>
              <option value="">Chọn bên nhận</option>
              <option value="AUTHORITY">Nộp trực tiếp cho đơn vị xử phạt</option>
              {data.hasOwner && outcome !== "OWNER" && (
                <option value="OWNER">Hoàn cho chủ xe đã nộp thay</option>
              )}
              <option value="PLATFORM">Hoàn cho GoRent đã nộp thay</option>
            </select>
          </label>
          {payee && payee !== "AUTHORITY" && <Proof label="Chứng từ đã nộp thay" />}
          {data.priorCharges.length > 0 && (
            <div className="rounded-xl bg-amber-50 p-3">
              <strong>Phí đã tính khi trả xe</strong>
              {data.priorCharges.map((c, i) => (
                <p key={i}>
                  {c.description} · {money(c.amount)}
                </p>
              ))}
              <label>
                Vì sao khoản này chưa thu trước đó?
                <textarea className={field} required minLength={5} name="prior" maxLength={1000} />
              </label>
            </div>
          )}
          <label className="flex gap-2">
            <input type="checkbox" name="checked" required />
            Đã kiểm tra chứng từ, người sử dụng xe, thời gian và các khoản đã thu.
          </label>
        </>
      )}
      {outcome && (
        <>
          <Reason label={f.status === "APPEALED" ? "Kết quả xem xét khiếu nại" : "Căn cứ kết luận"} />
          <button className="primary-button">
            {outcome === "DISMISS" ? "Xác nhận không truy thu" : "Gửi kết luận cho các bên"}
          </button>
        </>
      )}
    </form>
  );
}
export function Respond({ fine: f, data, send }: Props) {
  const [mode, set] = useState("");
  if (!data.role || data.role !== f.responsible || !["NOTIFIED", "ACCEPTED"].includes(f.status)) return null;
  const common = { version: f.version, amount: Number(f.dueAmount) };
  const wallet = data.role === "CUSTOMER" && f.payee !== "AUTHORITY";
  return (
    <div className="space-y-3">
      {f.status === "NOTIFIED" ? (
        <p>Xác nhận trách nhiệm chưa trừ tiền. Nếu thông tin sai, bạn có thể gửi khiếu nại kèm bằng chứng.</p>
      ) : (
        <p>Nếu đã nộp ngoài ví, chỉ gửi biên lai để đối soát. Không thanh toán lần nữa.</p>
      )}
      <div className="flex gap-2 flex-wrap">
        {f.status === "NOTIFIED" ? (
          <button type="button" className="primary-button" onClick={() => set("ACCEPT")}>
            Đồng ý với kết luận
          </button>
        ) : (
          <>
            {wallet && (
              <button type="button" className="primary-button" onClick={() => set("PAY_WALLET")}>
                Trả bằng ví GoRent
              </button>
            )}
            <button type="button" className="secondary-button" onClick={() => set("SUBMIT_RECEIPT")}>
              Đã nộp ngoài ví
            </button>
          </>
        )}
        <button type="button" className="secondary-button" onClick={() => set("APPEAL")}>
          Khiếu nại
        </button>
      </div>
      {mode && (
        <form
          key={mode}
          className="rounded-xl bg-slate-50 space-y-3 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void send(
              "respond",
              mode === "APPEAL"
                ? { version: f.version, action: mode, note: value(form, "note") }
                : {
                    ...common,
                    action: mode,
                    ...(mode === "SUBMIT_RECEIPT" ? { reference: value(form, "reference") } : {})
                  },
              fileOf(form),
              mode === "APPEAL" ? "APPEAL" : "PAYMENT"
            );
          }}
        >
          {mode === "APPEAL" ? (
            <>
              <Reason label="Nội dung khiếu nại" />
              <Proof optional label="Bằng chứng bổ sung (nếu có)" />
              <p>Khoản này sẽ tạm dừng thu trong lúc xem xét.</p>
            </>
          ) : (
            <>
              <p>
                {mode === "PAY_WALLET" ? "Trừ từ số dư khả dụng" : "Số tiền"} ·{" "}
                <strong>{money(f.dueAmount)}</strong> · Bên nhận {parties[f.payee!]}
              </p>
              {mode === "SUBMIT_RECEIPT" && (
                <>
                  <label className="block">
                    Mã giao dịch trên biên lai
                    <input name="reference" className={field} required minLength={3} maxLength={100} />
                  </label>
                  <Proof label="Biên lai đã nộp" />
                </>
              )}
              {mode === "PAY_WALLET" && (
                <label className="flex gap-2">
                  <input type="checkbox" required />
                  Tôi chưa thanh toán khoản này bằng hình thức khác.
                </label>
              )}
            </>
          )}
          <div className="flex gap-2 flex-wrap">
            <button className="primary-button">
              {mode === "APPEAL"
                ? "Gửi khiếu nại"
                : mode === "ACCEPT"
                  ? "Xác nhận trách nhiệm"
                  : mode === "PAY_WALLET"
                    ? "Xác nhận trừ ví"
                    : "Gửi biên lai"}
            </button>
            <button type="button" className="secondary-button" onClick={() => set("")}>
              Quay lại
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
export function Reconcile({ fine: f, data, send }: Props) {
  if (!data.finance || f.status !== "PAYMENT_REVIEW") return null;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void send("reconcile", {
          version: f.version,
          action: value(form, "decision"),
          reference: value(form, "reference"),
          amount: Number(form.get("amount")),
          note: value(form, "note")
        });
      }}
    >
      <p>
        Biên lai gửi {fineDate(f.events.at(-1)?.createdAt ?? "")} · Mã khai báo {f.paymentRef}. Đối chiếu với
        chứng từ thực tế trước khi xác nhận. Nếu trả lại biên lai, nhập mã và số tiền đang khai báo rồi ghi rõ
        sai lệch trong ghi chú. Không ghi có vào ví khi đã nộp ngoài hệ thống.
      </p>
      <label className="block">
        Mã giao dịch đối chiếu
        <input name="reference" className={field} required minLength={3} maxLength={100} />
      </label>
      <label className="block">
        Số tiền đối chiếu (đồng)
        <input className={field} type="number" name="amount" required min={1} max={9999999999} />
      </label>
      <label className="block">
        Kết quả đối soát
        <select name="decision" className={field} required>
          <option value="">Chọn kết quả</option>
          <option value="CONFIRM">Khớp, xác nhận đã nộp</option>
          <option value="REJECT">Trả lại biên lai để bổ sung</option>
        </select>
      </label>
      <Reason label="Ghi chú đối soát" />
      <button className="primary-button">Ghi nhận kết quả đối soát</button>
    </form>
  );
}
