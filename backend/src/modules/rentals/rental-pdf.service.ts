import type { RentalPdfKind } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { logger } from "../../config/logger";
import { documentHash } from "./rental-documents.format";
import { rentalDocuments } from "./rental-documents.service";
import { pdfSource, renderRentalPdf, type PdfSource } from "./rental-pdf";

type Pack = Awaited<ReturnType<typeof rentalDocuments>>;
const fingerprint = (source: PdfSource) => documentHash({ template: 1, source });

// The controller has already loaded a fresh, authorized pack. A match is
// required even if a job for this rental has not yet been processed.
export async function downloadRentalPdf(rentalId: string, pack: Pack, kind: RentalPdfKind) {
  const source = pdfSource(pack, kind);
  const saved = await prisma.rentalPdf.findFirst({
    where: { rentalId, kind, sourceHash: fingerprint(source), dueAt: null },
    select: { content: true }
  });
  if (saved?.content) return Buffer.from(saved.content);
  return renderRentalPdf(source, new Date(pack.generatedAt));
}

export async function processRentalPdfs(rentalId?: string) {
  const now = new Date();
  const jobs = await prisma.rentalPdf.findMany({
    where: { rentalId, dueAt: { lte: now } },
    orderBy: { dueAt: "asc" },
    take: 8,
    select: { rentalId: true, kind: true, revision: true, rental: { select: { customerId: true } } }
  });
  for (const job of jobs) {
    const { rentalId: id, kind, revision } = job;
    const where = { rentalId: id, kind, revision };
    // A short lease makes crashed jobs retryable, including across server restarts.
    const lease = new Date(Date.now() + 60000);
    const claimed = await prisma.rentalPdf.updateMany({
      where: { ...where, dueAt: { lte: now } },
      data: { dueAt: lease }
    });
    if (!claimed.count) continue;
    try {
      const pack = await rentalDocuments(id, { userId: job.rental.customerId, roles: ["CUSTOMER"] });
      const source = pdfSource(pack, kind);
      const generatedAt = new Date(pack.generatedAt);
      const content = await renderRentalPdf(source, generatedAt);
      await prisma.rentalPdf.updateMany({
        where: { ...where, dueAt: lease },
        data: { sourceHash: fingerprint(source), generatedAt, content: new Uint8Array(content), dueAt: null }
      });
    } catch (err) {
      logger.warn(
        { rentalId: id, kind, reason: err instanceof Error ? err.name : "PDF_ERROR" },
        "Không thể tạo PDF. Sẽ thử lại sau."
      );
    }
  }
}

export function startPdfWorker() {
  let running: Promise<void> | undefined;
  function tick() {
    if (running) return;
    running = processRentalPdfs()
      .catch(() => {
        logger.error("Không thể đọc hàng đợi chứng từ PDF.");
      })
      .finally(() => {
        running = undefined;
      });
  }
  tick();
  const timer = setInterval(tick, 5000);
  return async () => {
    clearInterval(timer);
    await running;
  };
}
