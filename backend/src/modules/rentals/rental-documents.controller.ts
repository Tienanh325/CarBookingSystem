import { downloadRentalPdf } from "./rental-pdf.service";
import type { Request, Response } from "express";
import { z } from "zod";
import { asyncHandler } from "../../utils/async-handler";
import { ok } from "../../utils/response";
import * as service from "./rental-documents.service";
import { renderDocumentHtml } from "./rental-documents.format";

export const acknowledgeSchema = z.object({
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  acknowledged: z.literal(true)
});
export const exportSchema = z
  .object({
    format: z.enum(["html", "json", "pdf"]).default("html"),
    type: z.enum(["bundle", "contract", "handover", "return", "invoice"]).default("bundle")
  })
  .strict()
  .refine(
    ({ format, type }) => format === "pdf" || type === "bundle",
    "Chỉ có thể tách chứng từ khi tải PDF."
  );
export const documents = asyncHandler(async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.json(ok(await service.rentalDocuments(req.params.id as string, req.auth!)));
});
export const issue = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.issueContract(req.params.id as string, req.auth!)));
});
export const acknowledge = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.acknowledgeContract(req.params.id as string, req.auth!, req.body.contentHash)));
});
export const exportDocuments = asyncHandler(async (req: Request, res: Response) => {
  const pack = await service.rentalDocuments(req.params.id as string, req.auth!);
  const { format, type } = exportSchema.parse(req.query);
  const safeCode = pack.bookingCode.replace(/[^a-zA-Z0-9_-]/g, "_");
  res.setHeader("Cache-Control", "private, no-store");
  if (format === "pdf") {
    const bytes = await downloadRentalPdf(req.params.id as string, pack, type);
    const suffix = {
      bundle: "bo-chung-tu",
      contract: "hop-dong",
      handover: "giao-xe",
      return: "nhan-lai-xe",
      invoice: "hoa-don"
    }[type];
    res.setHeader("Content-Disposition", `attachment; filename="GoRent-${safeCode}-${suffix}.pdf"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.type("application/pdf").send(bytes);
    return;
  }
  res.setHeader("Content-Disposition", `attachment; filename="GoRent-${safeCode}.${format}"`);
  res.type(format === "html" ? "text/html" : "application/json");
  res.send(format === "html" ? renderDocumentHtml(pack) : JSON.stringify(pack, null, 2));
});
