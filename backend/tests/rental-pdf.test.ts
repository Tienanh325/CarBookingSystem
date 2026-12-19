import { describe, expect, it } from "vitest";
import { pdfSource, renderRentalPdf } from "../src/modules/rentals/rental-pdf";
import { readPdf } from "./read-pdf";
import type { DocumentSection } from "../src/modules/rentals/rental-documents.format";
const created = new Date("2026-12-18T00:00:00Z");
const sections: DocumentSection[] = [
  {
    kind: "contract",
    title: "Các bên",
    rows: [
      { label: "Khách thuê", value: "Nguyễn Thị Ánh Hồng".normalize("NFD") },
      { label: "Trạng thái khi lập", value: "DRIVER_ASSIGNED" }
    ]
  },
  { kind: "handover", title: "Lúc giao", rows: [{ label: "Đồng hồ", value: "100 km" }] },
  { kind: "return", title: "Lúc trả", rows: [{ label: "Đồng hồ", value: "300 km" }] },
  { kind: "invoice", title: "Quyết toán", rows: [{ label: "Tổng quyết toán", value: "1.210.000 VND" }] },
  { title: "Phạt nguội sau chuyến", rows: [{ label: "Theo thông báo", value: "200.000 VND" }] }
];
const pack = { bookingCode: "GR-TEST", sections };
describe("5.7 PDF theo đơn", () => {
  it.each(["contract", "handover", "return", "invoice"] as const)(
    "tách riêng %s, không trộn khoản sau chuyến",
    async (kind) => {
      const source = pdfSource(pack, kind);
      expect(source.sections).toEqual(sections.filter((s) => s.kind === kind));
      const pdf = await renderRentalPdf(source, created);
      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
      const pages = await readPdf(pdf);
      expect(pages).toHaveLength(1);
      expect(pages[0]).toContain("GR-TEST");
      expect(pages[0]).toContain(source.sections[0].title);
      expect(pages[0]).not.toContain("200.000");
      expect(pages[0]).toContain("Trang 1 / 1");
    }
  );
  it("bộ chứng từ có đầy đủ dấu tiếng Việt, giờ Việt Nam và số tiền", async () => {
    const text = (await readPdf(await renderRentalPdf(pdfSource(pack, "bundle"), created))).join(" ");
    for (const word of [
      "Nguyễn Thị Ánh Hồng",
      "Đã phân công tài xế",
      "07:00:00",
      "Phạt nguội sau chuyến",
      "1.210.000 VND",
      "200.000 VND",
      "không phải chữ ký số"
    ])
      expect(text).toContain(word);
    expect(text).not.toContain("DRIVER_ASSIGNED");
  });
  it("ngắt dòng, lặp tiêu đề và đánh số trang khi ghi chú dài", async () => {
    const rows = [
      {
        label: "Ghi chú",
        value:
          "Ký hiệu " +
          "Z".repeat(240) +
          "\n" +
          Array.from({ length: 94 }, (_, i) => "Kiểm tra lốp xe số " + (i + 1)).join("\n") +
          "\nHoàn tất kiểm tra"
      }
    ];
    const pages = await readPdf(
      await renderRentalPdf({ ...pack, kind: "bundle", sections: [{ title: "Bàn giao", rows }] }, created)
    );
    expect(pages.length).toBeGreaterThanOrEqual(3);
    pages.forEach((p, i) => {
      expect(p).toContain("Trang " + (i + 1) + " / " + pages.length);
      expect(p).toContain("Bàn giao");
    });
    expect(pages.join("").match(/Z/g)).toHaveLength(240);
    expect(pages.at(-1)).toContain("Hoàn tất kiểm tra");
  });
  it("không coi mô tả trống là chứng từ đã có", () => {
    expect(() => pdfSource({ ...pack, sections: [{ title: "Hóa đơn", rows: [] }] }, "invoice")).toThrow(
      /chưa có chứng từ/
    );
  });
});
