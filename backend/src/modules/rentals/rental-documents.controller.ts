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
export const exportSchema = z.object({ format: z.enum(["html", "json"]).default("html") });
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
  const format = req.query.format === "json" ? "json" : "html";
  const safeCode = pack.bookingCode.replace(/[^a-zA-Z0-9_-]/g, "_");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Disposition", `attachment; filename="GoRent-${safeCode}.${format}"`);
  res.type(format === "html" ? "text/html" : "application/json");
  res.send(format === "html" ? renderDocumentHtml(pack) : JSON.stringify(pack, null, 2));
});
