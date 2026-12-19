import { describe, expect, it } from "vitest";
import { acknowledgeSchema, exportSchema } from "../src/modules/rentals/rental-documents.controller";
import { documentHash, renderDocumentHtml } from "../src/modules/rentals/rental-documents.format";

describe("rental document integrity and export", () => {
  it("hashes equivalent JSON regardless of database object-key ordering", () => {
    expect(documentHash({ b: [1, { y: 2, x: 1 }], a: "Hợp đồng" })).toBe(
      documentHash({ a: "Hợp đồng", b: [1, { x: 1, y: 2 }] })
    );
    expect(documentHash({ amount: "100.00" })).not.toBe(documentHash({ amount: "101.00" }));
    expect(documentHash([1, 2])).not.toBe(documentHash([2, 1]));
  });
  it("escapes hostile values in printable HTML and embeds no remote assets", () => {
    const html = renderDocumentHtml({
      bookingCode: '<script>alert("code")</script>',
      generatedAt: "2026-12-15",
      sections: [
        {
          title: '<img src=x onerror="alert(1)">',
          rows: [{ label: "<svg/onload=alert(1)>", value: "A & B <script>secret</script>" }]
        }
      ]
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<svg");
    expect(html).toContain("A &amp; B &lt;script&gt;");
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('charset="utf-8"');
    expect(html).toContain("chưa phải hóa đơn điện tử");
  });
  it("requires explicit acknowledgement of a specific hash", () => {
    expect(acknowledgeSchema.safeParse({ contentHash: "a".repeat(64), acknowledged: true }).success).toBe(
      true
    );
    for (const input of [
      {},
      { contentHash: "a".repeat(64) },
      { contentHash: "bad", acknowledged: true },
      { contentHash: "a".repeat(64), acknowledged: false }
    ])
      expect(acknowledgeSchema.safeParse(input).success).toBe(false);
  });
  it("preserves the default HTML bundle and allows individual documents only as PDFs", () => {
    expect(exportSchema.parse({})).toEqual({ format: "html", type: "bundle" });
    expect(exportSchema.parse({ format: "pdf" })).toEqual({ format: "pdf", type: "bundle" });
    for (const type of ["contract", "handover", "return", "invoice"]) {
      expect(exportSchema.safeParse({ format: "pdf", type }).success).toBe(true);
      expect(exportSchema.safeParse({ format: "html", type }).success).toBe(false);
      expect(exportSchema.safeParse({ format: "json", type }).success).toBe(false);
    }
    expect(exportSchema.safeParse({ format: "pdf", type: "other" }).success).toBe(false);
    expect(exportSchema.safeParse({ format: "exe" }).success).toBe(false);
  });
});
