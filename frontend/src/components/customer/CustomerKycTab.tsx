import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { mutate } from "../../services/api";
import { useLive } from "../../services/live";
import { date, labels, money, type CustomerDocument, type CustomerWallet, type VietQr } from "../../types";

const documents = [
  { type: "IDENTITY", name: "Căn cước công dân (CCCD)" },
  { type: "DRIVER_LICENSE", name: "Giấy phép lái xe (GPLX)" }
] as const;

export function CustomerKycTab({
  docs,
  wallet,
  onSubmit,
  onReloadWallet,
  busy
}: {
  docs: CustomerDocument[];
  wallet?: CustomerWallet | null;
  onSubmit: (e: FormEvent<HTMLFormElement>) => Promise<void>;
  onReloadWallet?: () => Promise<void>;
  busy: boolean;
}) {
  const { auth } = useLive();

  const [editing, setEditing] = useState<string>();
  const [amount, setAmount] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [topUp, setTopUp] = useState<{ id: string; vietQr: VietQr }>();
  const [now, setNow] = useState(Date.now);
  const pending = wallet?.pendingTopUps ?? [];
  const qr =
    topUp && pending.some((p) => p.id === topUp.id) && Date.parse(topUp.vietQr.expiresAt) > now
      ? topUp.vietQr
      : null;
  useEffect(() => {
    if (!pending.length) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pending.length]);
  const valid = Number.isInteger(Number(amount)) && Number(amount) >= 10000 && Number(amount) <= 100000000;
  async function createTopUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || creating || qr) return;
    setCreating(true);
    setError("");
    try {
      const payment = await mutate<{ id: string; vietQr: VietQr }>("/customers/me/wallet/top-ups", {
        amount: Number(amount)
      });
      setTopUp(payment);
      setNow(Date.now());
      setAmount("");
      await onReloadWallet?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCreating(false);
    }
  }
  const field = "block w-full mt-1 rounded-xl border border-slate-200 p-3 bg-white text-sm";
  return (
    <section className="max-w-7xl mx-auto p-4 lg:p-10 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 break-words">
          <h1 className="text-2xl font-bold">{auth?.user.fullName || "Hồ sơ cá nhân"}</h1>
          <p className="text-sm text-slate-600">
            {[auth?.user.phone, auth?.user.email].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Link
          className="bg-white border border-slate-200 rounded-xl px-4 py-3 font-semibold text-sm"
          to="/profile"
        >
          Sửa hồ sơ và đổi mật khẩu
        </Link>
      </header>
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <section className="bg-white rounded-2xl p-5 shadow-sm min-w-0">
          <h2 className="font-bold text-lg">Xác minh danh tính (KYC)</h2>
          <p className="text-sm mt-2 text-slate-600">
            Để thuê xe tự lái, hãy kiểm tra cả hai giấy tờ và thời hạn của bằng lái.
          </p>
          {documents.map(({ type, name }) => {
            const doc = docs.find((d) => d.type === type);
            const expired = doc?.expiresAt && Date.parse(doc.expiresAt) <= Date.now();
            const license = type === "DRIVER_LICENSE";
            return (
              <section className="mt-4 border-t border-slate-100 pt-4" key={type}>
                <h3 className="font-semibold">{name}</h3>
                <p className="my-2 text-sm">
                  {doc ? (expired ? "Đã hết hạn" : (labels[doc.status] ?? doc.status)) : "Chưa gửi"}
                  {doc?.licenseClass && " · Hạng " + doc.licenseClass}
                  {doc?.expiresAt && " · Hết hạn " + new Date(doc.expiresAt).toLocaleDateString("vi-VN")}
                </p>
                {doc?.status === "REJECTED" && (
                  <p className="text-red-700 text-sm mb-2">{doc.rejectionReason}</p>
                )}
                <button
                  type="button"
                  disabled={busy}
                  aria-expanded={editing === type}
                  className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold"
                  onClick={() => setEditing(editing === type ? undefined : type)}
                >
                  {editing === type ? "Đóng biểu mẫu" : (doc ? "Cập nhật " : "Gửi ") + name}
                </button>
                {editing === type && (
                  <form className="space-y-3 mt-3 text-sm" onSubmit={onSubmit}>
                    <input type="hidden" name="type" value={type} />
                    <label className="block">
                      Số giấy tờ
                      <input required minLength={5} maxLength={60} name="documentNumber" className={field} />
                    </label>
                    {license && (
                      <label className="block">
                        Hạng giấy phép lái xe
                        <input
                          required
                          maxLength={20}
                          name="licenseClass"
                          placeholder="Ví dụ B2"
                          className={field}
                        />
                      </label>
                    )}
                    <label className="block">
                      Ngày hết hạn{!license && " (nếu có)"}
                      <input className={field} type="date" name="expiresAt" required={license} />
                    </label>
                    <label className="block">
                      Tệp giấy tờ (JPG, PNG hoặc PDF, tối đa 10 MB)
                      <input
                        required
                        type="file"
                        name="documentFile"
                        accept="image/jpeg,image/png,application/pdf"
                        className={field}
                      />
                    </label>
                    <button className="bg-primary text-white rounded-xl p-3" disabled={busy}>
                      {busy ? "Đang gửi…" : "Gửi xác minh"}
                    </button>
                  </form>
                )}
              </section>
            );
          })}
        </section>
        <section className="min-w-0 rounded-2xl bg-white shadow-sm p-5 space-y-4">
          <h2 className="text-lg font-bold">Ví GoRent</h2>
          <div className="rounded-xl bg-slate-900 text-white p-5 space-y-2">
            <p className="text-sm">Số dư khả dụng</p>
            <p className="text-2xl text-amber-200 font-bold">
              {wallet ? money(wallet.availableBalance) : "—"}
            </p>
            <p className="text-sm">Đang tạm giữ · {wallet ? money(wallet.heldBalance) : "—"}</p>
          </div>
          {pending
            .filter((p) => Date.parse(p.expiresAt) > now)
            .map((p) => (
              <p key={p.id} className="text-sm break-words bg-amber-50 p-3 rounded-xl">
                Chờ nạp {money(p.amount)} · {p.paymentReference} · Hết hạn {date(p.expiresAt)}
              </p>
            ))}
          {qr ? (
            <div className="space-y-2 text-sm">
              <p>Nếu đã chuyển tiền, hãy kiểm tra số dư và không chuyển lại.</p>
              {qr.qrUrl && <img src={qr.qrUrl} alt="Mã nạp tiền vào ví" className="max-w-48 mx-auto" />}
              <p>
                {qr.accountName} · {qr.accountNumber}
              </p>
              <p>Nội dung chuyển khoản {qr.reference}</p>
            </div>
          ) : (
            <form className="space-y-3 text-sm" onSubmit={createTopUp}>
              <label className="block">
                Số tiền nạp (đồng)
                <input
                  type="number"
                  required
                  min={10000}
                  max={100000000}
                  step={1}
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className={field}
                  placeholder="Từ 10.000 đến 100.000.000 đồng"
                />
              </label>
              <button
                className="bg-primary text-white p-3 rounded-xl disabled:opacity-50"
                disabled={!wallet || !valid || creating}
              >
                {creating ? "Đang tạo…" : "Tạo yêu cầu nạp tiền"}
              </button>
            </form>
          )}
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          <button type="button" className="text-sm underline" onClick={() => void onReloadWallet?.()}>
            Cập nhật số dư
          </button>
        </section>
      </div>
    </section>
  );
}
