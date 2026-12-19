import { randomUUID } from "node:crypto";
import type { Prisma, RentalPdfKind } from "@prisma/client";

// Queue the new revision in the business transaction. A worker holding an old
// revision may finish rendering, but cannot replace the current document.
export async function queueRentalPdfs(
  tx: Prisma.TransactionClient,
  rentalId: string,
  ...kinds: RentalPdfKind[]
) {
  for (const kind of kinds) {
    const job = { revision: randomUUID(), dueAt: new Date() };
    await tx.rentalPdf.upsert({
      where: { rentalId_kind: { rentalId, kind } },
      create: { rentalId, kind, ...job },
      update: { ...job, content: null, sourceHash: null, generatedAt: null }
    });
  }
}
