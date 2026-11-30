import { CheckCircle2, FileUp } from "lucide-react";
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
      if (result.uploadUrl) {
        const response = await fetch(result.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file
        });
        if (!response.ok) throw new Error("Upload object storage thất bại");
      }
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
    <section className="surface-card" style={{ display: "grid", gap: 14 }}>
      <div>
        <span className="eyebrow">Pháp lý & Giấy phép</span>
        <h2 style={{ fontSize: 18, fontWeight: 750, marginTop: 2 }}>Hồ sơ & Bằng lái tài xế</h2>
      </div>
      {message && (
        <p className="inline-success" style={{ margin: 0 }}>
          <CheckCircle2 size={16} /> {message}
        </p>
      )}
      <Feedback error={error || documents.error} loading={documents.loading && !documents.data} />
      <div className="history-list">
        {documents.data?.map((item) => (
          <div className="history-row" key={item.id}>
            <div className="history-row-top">
              <strong>{labels[item.type] ?? item.type}</strong>
              <StatusBadge tone={statusTone(item.status)}>{labels[item.status] ?? item.status}</StatusBadge>
            </div>
            <span>
              {item.originalName || "Tệp đính kèm"}
              {item.expiresAt ? ` · Hết hạn ${new Date(item.expiresAt).toLocaleDateString("vi-VN")}` : ""}
            </span>
            {item.rejectionReason && <small className="danger-text">{item.rejectionReason}</small>}
          </div>
        ))}
        {!documents.loading && !documents.data?.length && (
          <p className="empty-copy">Chưa có giấy tờ nào được tải lên.</p>
        )}
      </div>
      <form className="live-form" onSubmit={upload} style={{ margin: 0 }}>
        <label>
          Loại hồ sơ
          <select name="type">
            <option value="DRIVER_LICENSE">Giấy phép lái xe (B2/C/D)</option>
            <option value="IDENTITY">CCCD / CMND</option>
            <option value="HEALTH_CHECK">Giấy khám sức khỏe</option>
            <option value="CRIMINAL_RECORD">Lý lịch tư pháp</option>
          </select>
        </label>
        <div className="coordinate-fields">
          <label>
            Tệp đính kèm (JPG/PNG/PDF)
            <input name="file" type="file" accept="image/jpeg,image/png,application/pdf" required />
          </label>
          <label>
            Ngày hết hạn (nếu có)
            <input name="expiresAt" type="date" />
          </label>
        </div>
        <button className="primary-button" disabled={busy}>
          <FileUp size={16} /> Tải giấy tờ lên
        </button>
      </form>
    </section>
  );
}
