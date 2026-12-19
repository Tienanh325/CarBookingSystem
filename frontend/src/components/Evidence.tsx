import { useState, useEffect } from "react";
import { apiRequest } from "../services/api";
type Upload = { key: string; signature: string; expires: number; mimeType: string; size: number };
export async function uploadFile(path: string, file: File, allowPdf = false) {
  if (
    !["image/png", "image/jpeg", ...(allowPdf ? ["application/pdf"] : [])].includes(file.type) ||
    !file.size ||
    file.size > 5242880
  )
    throw new Error("Tệp không đúng định dạng hoặc vượt quá 5 MB.");
  return apiRequest<Upload>(path, {
    method: "POST",
    headers: { "Content-Type": file.type },
    body: file,
    signal: AbortSignal.timeout(30000)
  });
}
export function readPhotos(form: FormData) {
  return JSON.parse(String(form.get("photos") || "[]")) as Upload[];
}
export function InspectionFields({ path }: { path: string }) {
  const [photos, setPhotos] = useState<Upload[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function handle(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    setPhotos([]);
    setError("");
    setLoading(true);
    input.setCustomValidity("Đang tải ảnh, vui lòng chờ.");
    try {
      if (!files.length || files.length > 12) throw new Error("Chọn từ 1 đến 12 ảnh.");
      const results: Upload[] = [];
      for (const file of files) results.push(await uploadFile(path, file));
      setPhotos(results);
      input.setCustomValidity("");
    } catch (e) {
      input.value = "";
      input.setCustomValidity("");
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="min-w-0 space-y-1">
      <label>
        Ảnh hiện trạng khi {path.endsWith("CHECK_IN") ? "giao" : "trả"} xe
        <input
          type="file"
          className="w-full min-w-0"
          multiple
          accept="image/jpeg,image/png"
          required
          aria-busy={loading}
          onClick={(e) => {
            if (loading) e.preventDefault();
          }}
          onChange={(e) => void handle(e.currentTarget)}
        />
      </label>
      <input name="photos" type="hidden" value={JSON.stringify(photos)} />
      <p role="status" className="text-xs">
        {loading
          ? "Đang tải ảnh…"
          : photos.length
            ? "Đã tải " + photos.length + " ảnh."
            : "Chọn 1–12 ảnh JPEG hoặc PNG, tối đa 5 MB mỗi ảnh. Nên chụp thân xe, đồng hồ và vết xước."}
      </p>
      {path.endsWith("CHECK_IN") && (
        <p className="text-xs">Nếu chưa có mã, gửi biên bản để khách tự xác nhận bằng mã bàn giao.</p>
      )}
      {error && (
        <p className="error-line" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function EvidencePhoto({
  rentalId,
  photoId,
  label
}: {
  rentalId: string;
  photoId: string;
  label: string;
}) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setUrl("");
    setFailed(false);
    void apiRequest<{ url: string }>("/rentals/" + rentalId + "/photos/" + photoId)
      .then((r) => {
        if (active) setUrl(r.url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [rentalId, photoId, retry]);
  if (failed)
    return (
      <button type="button" onClick={() => setRetry(retry + 1)}>
        Thử tải lại {label}
      </button>
    );
  return url ? (
    <a href={url} target="_blank" rel="noreferrer">
      <img
        className="rounded-xl object-cover aspect-[4/3] w-full max-w-xs"
        src={url}
        alt={label}
        onError={() => setFailed(true)}
      />
    </a>
  ) : (
    <span>Đang tải ảnh…</span>
  );
}
export function DamageClaim() {
  const [enabled, toggle] = useState(false);
  return (
    <fieldset className="space-y-2">
      <label>
        <input type="checkbox" checked={enabled} onChange={(e) => toggle(e.target.checked)} /> Đề nghị bồi
        thường hư hỏng
      </label>
      {enabled && (
        <>
          <p className="text-sm">
            Đính kèm ảnh hư hỏng trong biên bản trả xe. Khách có thể khiếu nại trước khi quyết toán.
          </p>
          <label>
            Mô tả hư hỏng
            <input name="damageDescription" required minLength={2} maxLength={500} pattern=".*\S.*\S.*" />
          </label>
          <label>
            Số tiền đề nghị (đồng)
            <input name="damageAmount" required type="number" min={1} max={9999999999} step={1} />
          </label>
        </>
      )}
    </fieldset>
  );
}
export function readDamageClaim(form: FormData) {
  return form.has("damageAmount")
    ? [
        {
          category: "DAMAGE_FEE",
          description: String(form.get("damageDescription")).trim(),
          unitPrice: Number(form.get("damageAmount")),
          quantity: 1
        }
      ]
    : [];
}
