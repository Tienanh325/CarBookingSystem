import { useState } from "react";
import { downloadFile, mutate } from "../services/api";
import { useResource } from "../services/live";

type DocumentPack = {
  bookingCode: string;
  notice: string;
  generatedAt: string;
  contract: { contentHash: string; acknowledgedAt: string | null } | null;
  canIssue: boolean;
  canAcknowledge: boolean;
  sections: { title: string; rows: { label: string; value: string }[] }[];
};

export function RentalDocuments({ rentalId }: { rentalId: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const pack = useResource<DocumentPack>(open ? `/rentals/${rentalId}/documents` : null);
  async function action(kind: "issue" | "acknowledge") {
    setBusy(true);
    setError("");
    try {
      await mutate(
        `/rentals/${rentalId}/contract${kind === "acknowledge" ? "/acknowledge" : ""}`,
        kind === "acknowledge" ? { contentHash: pack.data?.contract?.contentHash, acknowledged } : {}
      );
      setAcknowledged(false);
      await pack.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function download(format: "html" | "json") {
    setBusy(true);
    setError("");
    try {
      const file = await downloadFile(`/rentals/${rentalId}/documents/export?format=${format}`);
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
    }
  }
  return (
    <section className="panel space-y-4" aria-label="Hợp đồng và chứng từ">
      <button
        type="button"
        className="secondary-button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        Hợp đồng và chứng từ
      </button>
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
                  Tải hồ sơ để in
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => void download("json")}
                >
                  Tải dữ liệu chứng từ
                </button>
              </div>
              <p className="text-sm">
                Bản tải để in có thể mở trong trình duyệt và lưu thành PDF. Hồ sơ phản ánh dữ liệu tại thời
                điểm xuất.
              </p>
              {pack.data.sections.map((section, index) => (
                <section key={`${section.title}-${index}`} className="border-t py-4">
                  <h4 className="font-bold">{section.title}</h4>
                  <dl className="grid gap-2 sm:grid-cols-[220px_1fr]">
                    {section.rows.map((row, index) => (
                      <div key={index} className="contents">
                        <dt className="font-medium">{row.label}</dt>
                        <dd className="whitespace-pre-wrap break-words min-w-0">{row.value}</dd>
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
                      onChange={(event) => setAcknowledged(event.target.checked)}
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
