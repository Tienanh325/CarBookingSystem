import { useState } from "react";
import { downloadFile, mutate } from "../services/api";
import { useResource } from "../services/live";

import { Download } from "lucide-react";
import { labels } from "../types";
const pdfOptions = [
  ["contract", "Hợp đồng"],
  ["handover", "Biên bản giao xe"],
  ["return", "Biên bản nhận lại xe"],
  ["invoice", "Hóa đơn quyết toán nội bộ"]
] as const;
type PdfKind = "bundle" | (typeof pdfOptions)[number][0];
const translations = new Set([
  "Trạng thái",
  "Trạng thái đơn",
  "Trạng thái khi lập",
  "Phương thức thanh toán",
  "Phương thức",
  "Loại",
  "Mục đích"
]);
type DocumentPack = {
  availablePdfs: PdfKind[];
  bookingCode: string;
  notice: string;
  generatedAt: string;
  contract: { contentHash: string; acknowledgedAt: string | null } | null;
  canIssue: boolean;
  canAcknowledge: boolean;
  sections: { title: string; rows: { label: string; value: string }[] }[];
};

export function RentalDocuments({ rentalId, expanded = false }: { rentalId: string; expanded?: boolean }) {
  const [open, setOpen] = useState(expanded);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [acknowledgedHash, setAcknowledgedHash] = useState("");
  const [downloading, setDownloading] = useState(false);
  const pack = useResource<DocumentPack>(open ? `/rentals/${rentalId}/documents` : null);
  const acknowledged = !!acknowledgedHash && acknowledgedHash === pack.data?.contract?.contentHash;
  async function action(kind: "issue" | "acknowledge") {
    setBusy(true);
    setError("");
    try {
      await mutate(
        `/rentals/${rentalId}/contract${kind === "acknowledge" ? "/acknowledge" : ""}`,
        kind === "acknowledge" ? { contentHash: pack.data?.contract?.contentHash, acknowledged } : {}
      );
      setAcknowledgedHash("");
      await pack.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function download(format: "html" | "json" | "pdf", type: PdfKind = "bundle") {
    setDownloading(true);
    setBusy(true);
    setError("");
    try {
      const suffix = format === "pdf" ? "&type=" + type : "";
      const file = await downloadFile(`/rentals/${rentalId}/documents/export?format=${format}${suffix}`);
      if (format === "pdf" && file.blob.type !== "application/pdf")
        throw new Error("Máy chủ chưa trả về tệp PDF. Hãy thử lại sau.");

      const url = URL.createObjectURL(file.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setDownloading(false);
    }
  }
  return (
    <section className="panel space-y-4" aria-label="Hợp đồng và chứng từ">
      {!expanded && (
        <button
          type="button"
          className="secondary-button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          Hợp đồng và chứng từ
        </button>
      )}
      {open && (
        <>
          {(error || pack.error) && (
            <p role="alert">
              {error || pack.error}
              <button type="button" onClick={() => void pack.reload()}>
                Tải lại hồ sơ
              </button>
            </p>
          )}
          {pack.loading && <p role="status">Đang tải hồ sơ…</p>}
          {pack.data && (
            <>
              <h3>Hồ sơ đơn {pack.data.bookingCode}</h3>
              <p>{pack.data.notice}</p>
              <div className="space-y-3">
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() => void download("pdf")}
                >
                  <Download size={16} aria-hidden="true" /> Tải bộ chứng từ (PDF)
                </button>
                <div className="grid gap-2 sm:grid-cols-2" aria-label="Tải từng chứng từ PDF">
                  {pdfOptions
                    .filter(([key]) => pack.data?.availablePdfs?.includes(key))
                    .map(([key, title]) => (
                      <button
                        type="button"
                        key={key}
                        className="secondary-button flex items-center justify-start gap-2"
                        disabled={busy}
                        onClick={() => void download("pdf", key)}
                      >
                        <Download size={16} aria-hidden="true" /> {title} (PDF)
                      </button>
                    ))}
                </div>
                <p className="text-sm">
                  Chỉ hiển thị tệp đã có dữ liệu. Biên bản có sau khi lập lúc giao hoặc nhận lại xe. Hóa đơn
                  có sau quyết toán.
                </p>
                {downloading && <p role="status">Đang chuẩn bị tệp tải xuống…</p>}
              </div>
              <div className="flex flex-wrap gap-3">
                {pack.data.canIssue && (
                  <button
                    type="button"
                    className="primary-button"
                    disabled={busy}
                    onClick={() => void action("issue")}
                  >
                    Lập bản hợp đồng
                  </button>
                )}
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => void download("html")}
                >
                  Tải bản để in (HTML)
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => void download("json")}
                >
                  Tải dữ liệu (JSON)
                </button>
              </div>

              {pack.data.sections.map((section, index) => (
                <section key={`${section.title}-${index}`} className="border-t py-4">
                  <h4 className="font-bold">{section.title}</h4>
                  <dl className="grid gap-2 sm:grid-cols-[220px_1fr]">
                    {section.rows.map((row, index) => (
                      <div key={index} className="contents">
                        <dt className="font-medium">{row.label}</dt>
                        <dd className="whitespace-pre-wrap break-words min-w-0">
                          {translations.has(row.label) && Object.hasOwn(labels, row.value)
                            ? labels[row.value]
                            : row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
              {pack.data.canAcknowledge && (
                <div className="space-y-3">
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={acknowledged}
                      onChange={(event) =>
                        setAcknowledgedHash(
                          event.target.checked ? (pack.data?.contract?.contentHash ?? "") : ""
                        )
                      }
                    />
                    Tôi đã đọc bản hợp đồng được hiển thị ở trên.
                  </label>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={busy || !acknowledged}
                    onClick={() => void action("acknowledge")}
                  >
                    Xác nhận đã đọc hợp đồng
                  </button>
                </div>
              )}
              {pack.data.contract?.acknowledgedAt && <p role="status">Đã ghi nhận xác nhận đọc hợp đồng.</p>}
            </>
          )}
        </>
      )}
    </section>
  );
}
