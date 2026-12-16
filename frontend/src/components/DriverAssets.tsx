import { useState, type FormEvent } from "react";
import { mutate } from "../services/api";
import { useResource } from "../services/live";
import { labels } from "../types";
import { Feedback } from "./LiveUI";
import { StatusBadge, statusTone } from "./StatusBadge";

type DocumentItem = {
  id: string;
  type: string;
  originalName?: string | null;
  status: string;
  expiresAt?: string | null;
  rejectionReason?: string | null;
};

export function DriverAssets() {
  const documents = useResource<DocumentItem[]>("/drivers/me/documents");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file") as File;
    if (!file?.size) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await mutate<{ uploadUrl: string | null }>("/drivers/me/documents/upload-url", {
        type: data.get("type"),
        fileName: file.name,
        mimeType: file.type,
        fileSize: file.size,
        ...(data.get("expiresAt") ? { expiresAt: new Date(String(data.get("expiresAt"))).toISOString() } : {})
      });
      if (!result.uploadUrl) throw new Error("Không nhận được liên kết tải lên");
      const response = await fetch(result.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type, "If-None-Match": "*" },
        body: file
      });
      if (!response.ok) throw new Error("Không thể tải hồ sơ lên kho tệp");
      form.reset();
      setMessage("Đã tải lên hồ sơ tài xế, đang chờ quản trị viên duyệt.");
      await documents.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-7 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <span className="eyebrow">Pháp lý & Bằng lái VIP</span>
            <h2 className="font-heading text-lg font-bold text-slate-900">Hồ sơ đã nộp</h2>
          </div>
          <span className="px-3 py-1 rounded-full bg-amber-50 text-[#775a19] text-xs font-bold">
            {documents.data?.length ?? 0} tài liệu
          </span>
        </div>

        <Feedback error={error || documents.error} loading={documents.loading && !documents.data} />
        {message && <p className="inline-success">{message}</p>}

        <div className="space-y-3">
          {documents.data?.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <strong className="font-heading text-sm font-bold text-slate-900 block">
                  {labels[item.type] ?? item.type}
                </strong>
                <span className="text-xs text-slate-500">
                  {item.originalName || "Tệp đính kèm"}
                  {item.expiresAt ? ` · Hết hạn ${new Date(item.expiresAt).toLocaleDateString("vi-VN")}` : ""}
                </span>
                {item.rejectionReason && (
                  <p className="text-xs text-red-600 font-semibold mt-1">{item.rejectionReason}</p>
                )}
              </div>
              <StatusBadge tone={statusTone(item.status)}>{labels[item.status] ?? item.status}</StatusBadge>
            </div>
          ))}
          {!documents.loading && !documents.data?.length && (
            <p className="text-sm text-slate-500 py-4 text-center">Chưa có giấy tờ nào được tải lên.</p>
          )}
        </div>
      </section>

      <section className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-4">
        <div>
          <span className="eyebrow">Tải lên định danh</span>
          <h2 className="font-heading text-lg font-bold text-slate-900">Bổ sung giấy tờ tài xế</h2>
        </div>

        <form className="live-form" onSubmit={upload}>
          <label>
            Loại hồ sơ
            <select name="type">
              <option value="DRIVER_LICENSE">Giấy phép lái xe (B2/C/D)</option>
              <option value="IDENTITY">CCCD / CMND</option>
              <option value="HEALTH_CHECK">Giấy khám sức khỏe</option>
              <option value="CRIMINAL_RECORD">Lý lịch tư pháp</option>
            </select>
          </label>
          <label>
            Ngày hết hạn (nếu có)
            <input name="expiresAt" type="date" />
          </label>
          <label>
            Chọn ảnh hoặc PDF hồ sơ
            <input name="file" type="file" accept="image/*,.pdf" required />
          </label>
          <button type="submit" disabled={busy} className="primary-button">
            Tải lên thẩm định
          </button>
        </form>
      </section>
    </div>
  );
}
