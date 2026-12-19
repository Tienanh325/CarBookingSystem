import PDFDocument from "pdfkit";
import type { RentalPdfKind } from "@prisma/client";
import type { DocumentSection } from "./rental-documents.format";
import { ApiError } from "../../utils/api-error";

export const pdfTitles = {
  contract: "Hợp đồng thuê xe",
  handover: "Biên bản giao xe",
  return: "Biên bản nhận lại xe",
  invoice: "Hóa đơn quyết toán nội bộ",
  bundle: "Bộ chứng từ theo đơn"
} satisfies Record<RentalPdfKind, string>;

const words: Record<string, string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  PENDING_CONFIRMATION: "Chờ chủ xe duyệt",
  CONFIRMED: "Đã xác nhận",
  DRIVER_ASSIGNED: "Đã phân công tài xế",
  READY_FOR_HANDOVER: "Sẵn sàng giao xe",
  IN_RENTAL: "Đang thuê",
  OVERDUE: "Quá hạn",
  RETURN_INSPECTION: "Chờ xác nhận trả xe",
  DISPUTED: "Đang tranh chấp",
  COMPLETED: "Đã hoàn tất",
  CANCELLED_BY_CUSTOMER: "Khách đã hủy",
  CANCELLED_BY_OWNER: "Chủ xe đã hủy",
  CANCELLED_BY_SYSTEM: "Hệ thống đã hủy",
  EXPIRED: "Đã hết hạn",
  PENDING: "Đang chờ xử lý",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
  RESOLVED: "Đã xử lý",
  VEHICLE_CHANGE: "Đổi xe",
  NO_SHOW: "Không đến nhận xe",
  RESPONSE_TIMEOUT: "Quá hạn phản hồi",
  PROPOSED: "Đề xuất",
  WAIVED: "Đã miễn",
  EXTENSION_FEE: "Phí gia hạn",
  OVERAGE_KM: "Vượt quãng đường",
  LATE_RETURN: "Trả xe muộn",
  FUEL_SHORTAGE: "Thiếu nhiên liệu",
  CLEANING_FEE: "Phí vệ sinh",
  DAMAGE_FEE: "Bồi thường hư hỏng",
  TOLL_AND_FINE: "Cầu đường hoặc tiền phạt",
  CANCELLATION_FEE: "Phí hủy",
  CASH: "Tiền mặt",
  CARD: "Thẻ",
  WALLET: "Ví GoRent",
  VIETQR: "Chuyển khoản VietQR",
  RENTAL_INITIAL: "Thanh toán ban đầu",
  EXTENSION: "Gia hạn",
  EXTRA_SETTLEMENT: "Quyết toán bổ sung",
  AUTHORIZED: "Đã giữ tiền",
  PARTIALLY_PAID: "Đã trả một phần",
  PAID: "Đã thanh toán",
  FAILED: "Thất bại",
  VOIDED: "Đã hủy",
  REFUND_PENDING: "Chờ hoàn tiền",
  REFUNDED: "Đã hoàn tiền"
};
const translate = new Set([
  "Trạng thái khi lập",
  "Trạng thái đơn",
  "Trạng thái",
  "Loại",
  "Mục đích",
  "Phương thức",
  "Phương thức thanh toán"
]);
const labels: Record<string, string> = {
  VAT: "Thuế giá trị gia tăng (VAT)",
  "Tiền VAT": "Thuế giá trị gia tăng (VAT)",
  "Thuế suất VAT": "Thuế suất (VAT)",
  "VAT trong gia hạn": "Thuế gia hạn (VAT)",
  "SHA-256": "Mã kiểm tra (SHA-256)"
};
const regular = require.resolve("@expo-google-fonts/be-vietnam-pro/400Regular/BeVietnamPro_400Regular.ttf");
const bold = require.resolve("@expo-google-fonts/be-vietnam-pro/600SemiBold/BeVietnamPro_600SemiBold.ttf");
const ink = "#142E40",
  teal = "#006F68",
  slate = "#466277",
  pale = "#E3F4EF";
const clean = (s: string) =>
  s
    .normalize("NFC")
    .replaceAll("→", "đến")
    .replaceAll("\r", "")
    .replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === "\n" ? c : " "));
export type PdfSource = { kind: RentalPdfKind; bookingCode: string; sections: DocumentSection[] };

export function pdfSource(
  pack: { bookingCode: string; sections: DocumentSection[] },
  kind: RentalPdfKind
): PdfSource {
  const sections = kind === "bundle" ? pack.sections : pack.sections.filter((s) => s.kind === kind);
  if (!sections.length)
    throw new ApiError(409, "DOCUMENT_NOT_READY", "Đơn chưa có chứng từ này. Hãy kiểm tra lại tiến độ đơn.");
  return { kind, bookingCode: pack.bookingCode, sections };
}

type Doc = PDFKit.PDFDocument;
// Wrap at spaces when possible and split long IDs without dropping any characters.
function lines(doc: Doc, text: string, width: number) {
  const out: string[] = [];
  for (const paragraph of clean(text).split("\n")) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (doc.widthOfString(next) <= width) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      line = "";
      for (const ch of word) {
        if (doc.widthOfString(line + ch) > width) {
          out.push(line);
          line = "";
        }
        line += ch;
      }
    }
    out.push(line);
  }
  return out;
}
function pdfTitle(source: PdfSource) {
  return source.kind === "contract"
    ? source.sections.some((s) =>
        s.rows.some((r) => r.label === "Loại dịch vụ" && r.value === "Thuê tài xế riêng")
      )
      ? "Hợp đồng thuê tài xế"
      : pdfTitles.contract
    : pdfTitles[source.kind];
}
function draw(doc: Doc, source: PdfSource, generatedAt: Date) {
  const left = 40,
    right = 555,
    width = right - left,
    bottom = 760,
    lead = 14;
  const title = pdfTitle(source);
  const stamp = generatedAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false });
  doc.registerFont("body", regular).registerFont("bold", bold);
  function font(size: number, strong = false) {
    return doc.font(strong ? "bold" : "body").fontSize(size);
  }
  const print = (s: string, x: number, y: number, size: number, color = ink, strong = false, end = false) => {
    font(size, strong).fillColor(color);
    doc.text(s, end ? x - doc.widthOfString(s) : x, y, { lineBreak: false });
  };
  let y = 0,
    pages = 0;
  function page() {
    if (++pages > 150) throw new ApiError(422, "PDF_SIZE", "Hồ sơ quá dài. Vui lòng tải từng chứng từ.");
    doc.addPage();
    doc.rect(0, 0, 595.28, 5).fill(teal);
    print("GoRent", left, 24, 17, teal, true);
    print("ĐƠN THUÊ   /   " + source.bookingCode, right, 31, 9, slate, true, true);
    print(title, left, 55, 21, ink, true);
    print("Lập bản PDF lúc " + stamp + " (giờ Việt Nam)", left, 87, 9, slate);
    y = 112;
  }
  page();
  source.sections.forEach((part, i) => {
    const heading =
      source.kind === "invoice" && part.title === pdfTitles.invoice
        ? "Thông tin quyết toán"
        : (source.kind === "handover" || source.kind === "return") && part.title === pdfTitles[source.kind]
          ? "Thông tin bàn giao và hiện trạng"
          : part.title;
    const caption = String(i + 1).padStart(2, "0") + "    " + heading;
    const header = (continued: boolean) => {
      const text = lines(font(10.5, true), caption + (continued ? " (tiếp theo)" : ""), width - 25);
      const h = 14 * text.length + 13;
      if (y + h + 38 > bottom) page();
      doc.roundedRect(left, y, width, h, 4).fill(pale);
      text.forEach((s, n) => print(s, left + 11, y + 6 + 14 * n, 10.5, teal, true));
      y += h;
    };
    const rows = part.rows.map((row) => {
      const important = ["Tổng quyết toán", "Tổng tiền thuê dự kiến", "Tổng chặng"].includes(row.label);
      const label = lines(
        font(9, true),
        Object.hasOwn(labels, row.label) ? labels[row.label] : row.label,
        156
      );
      const value =
        translate.has(row.label) && Object.hasOwn(words, row.value) ? words[row.value] : row.value;
      const data = lines(font(9.5, important), value, 316);
      return { important, label, data, count: Math.max(label.length, data.length) };
    });
    const estimated = rows.reduce((sum, row) => sum + lead * row.count + 10, 28);
    if (y + estimated > bottom && estimated <= bottom - 112) page();
    header(false);
    for (const { label, data, count, important } of rows) {
      let start = 0;
      while (start < count) {
        if (y + lead + 10 > bottom || (start === 0 && count <= 8 && y + count * lead + 10 > bottom)) {
          page();
          header(true);
        }
        const amount = Math.min(Math.floor((bottom - y - 10) / lead), count - start);
        const h = amount * lead + 10;
        if (important) doc.rect(left, y, width, h).fill("#F0FAF8");
        for (let j = 0; j < amount; j++) {
          const k = start + j;
          if (label[k]) print(label[k], left + 11, y + 5 + j * lead, 9, important ? teal : slate, true);
          if (data[k]) print(data[k], left + 187, y + 5 + j * lead, 9.5, important ? teal : ink, important);
        }
        start += amount;
        y += h;
        doc.rect(left, y - 0.5, width, 0.5).fill("#D8E3EA");
      }
    }
    y += 12;
  });
  for (let index = 0; index < pages; index++) {
    doc.switchToPage(index);
    doc.rect(left, 777, width, 0.8).fill("#C6D8DF");
    print("Chứng từ nội bộ GoRent. Xác nhận đã đọc không phải chữ ký số.", left, 786, 8.4, slate);
    print("Tài liệu này không thay thế hóa đơn điện tử do nhà cung cấp phát hành.", left, 799, 8.4, slate);
    print("Trang " + (index + 1) + " / " + pages, right, 791, 9, teal, true, true);
  }
}

export function renderRentalPdf(source: PdfSource, generatedAt: Date): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 0,
      bufferPages: true,
      autoFirstPage: false,
      info: {
        Title: pdfTitle(source) + " - " + source.bookingCode,
        Author: "GoRent",
        CreationDate: generatedAt
      }
    });
    const chunks: Buffer[] = [];
    doc.on("data", (buf: Buffer) => chunks.push(buf));
    doc.once("error", reject);
    doc.once("end", () => resolve(Buffer.concat(chunks)));
    try {
      draw(doc, source, generatedAt);
      doc.end();
    } catch (error) {
      doc.destroy();
      reject(error);
    }
  });
}
