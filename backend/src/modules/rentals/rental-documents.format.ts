import { createHash } from "node:crypto";

export type DocumentSection = {
  kind?: "contract" | "handover" | "return" | "invoice";
  title: string;
  rows: { label: string; value: string }[];
};
export const documentNotice =
  "Hồ sơ nghiệp vụ GoRent. Xác nhận đã đọc không phải chữ ký số. Chứng từ tổng hợp chưa phải hóa đơn điện tử do cơ quan thuế hoặc nhà cung cấp phát hành.";

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(",")}}`;
  return JSON.stringify(value) ?? "null";
}
export function documentHash(snapshot: unknown) {
  return createHash("sha256").update(canonical(snapshot)).digest("hex");
}
export function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!
  );
}
export function renderDocumentHtml(input: {
  bookingCode: string;
  generatedAt: string;
  sections: DocumentSection[];
}) {
  const sections = input.sections
    .map(
      (section) =>
        `<section><h2>${escapeHtml(section.title)}</h2><dl>${section.rows.map((row) => `<dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.value)}</dd>`).join("")}</dl></section>`
    )
    .join("");
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>Hồ sơ ${escapeHtml(input.bookingCode)}</title><style>body{font:15px/1.6 Arial,sans-serif;max-width:900px;margin:32px auto;padding:0 20px;color:#182633}h1,h2{line-height:1.3}section{border-top:1px solid #bbb;margin-top:24px}dl{display:grid;grid-template-columns:240px 1fr;gap:8px}dt{font-weight:bold}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}small{color:#555}@media print{body{margin:0;max-width:none}h2{break-after:avoid}dt,dd{break-inside:avoid}}</style><body><h1>Hồ sơ đơn ${escapeHtml(input.bookingCode)}</h1><p>${escapeHtml(documentNotice)}</p><p>Lưu hoặc in thành PDF bằng chức năng In của trình duyệt.</p><small>Thời điểm xuất: ${escapeHtml(input.generatedAt)}</small>${sections}</body></html>`;
}
