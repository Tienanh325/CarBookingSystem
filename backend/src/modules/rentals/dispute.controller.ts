import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { uploadEvidence, uploadProofSchema, verifyEvidence } from "../../integrations/evidence";
import { signedDownloadUrl } from "../../integrations/object-storage.service";
import { asyncHandler } from "../../utils/async-handler";
import { ApiError } from "../../utils/api-error";
import { ok } from "../../utils/response";
import { authorizePermission } from "../../middlewares/auth.middleware";
import { notifyRental } from "../../realtime/socket";
import { lockRentalForChange } from "./rental-lock";

export const statement = z.object({
  note: z.string().trim().min(3).max(1000),
  upload: uploadProofSchema.optional()
});
const scope = (id: string, user: string) => "rentals/" + id + "/dispute/" + user;
async function participant(db: Pick<typeof prisma, "rentalBooking">, id: string, user: string) {
  const rental = await db.rentalBooking.findUnique({
    where: { id },
    select: {
      status: true,
      customerId: true,
      owner: { select: { userId: true } },
      driver: { select: { userId: true } }
    }
  });
  if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê.");
  const role =
    rental.customerId === user
      ? "CUSTOMER"
      : rental.owner?.userId === user
        ? "OWNER"
        : rental.driver?.userId === user
          ? "DRIVER"
          : null;
  return { role, status: rental.status };
}
async function contributor(db: Pick<typeof prisma, "rentalBooking">, id: string, user: string) {
  const { role, status } = await participant(db, id, user);
  if (!role) throw new ApiError(403, "DISPUTE_ACCESS", "Bạn không thuộc đơn thuê này.");
  if (status !== "DISPUTED") throw new ApiError(409, "DISPUTE_CLOSED", "Đơn không còn nhận bằng chứng.");
  return role;
}
export const upload = asyncHandler(async (req, res) => {
  const id = String(req.params.id),
    user = req.auth!.userId;
  await contributor(prisma, id, user);
  res.json(ok(await uploadEvidence(scope(id, user), req.body, req.header("content-type") ?? "", true)));
});
export const submit = asyncHandler(async (req, res) => {
  const id = String(req.params.id),
    user = req.auth!.userId;
  const { note, upload: receipt } = req.body as z.infer<typeof statement>;
  const result = await prisma.$transaction(async (tx) => {
    await lockRentalForChange(tx, id);
    const role = await contributor(tx, id, user);
    const file = receipt ? verifyEvidence(scope(id, user), receipt, true) : null;
    const previous = await tx.auditLog.findMany({
      where: { entityType: "RENTAL", entityId: id, action: "RENTAL_DISPUTE_EVIDENCE", actorId: user },
      select: { metadata: true }
    });
    if (
      previous.some((e) => {
        const m = e.metadata as Prisma.JsonObject;
        return file ? m.objectKey === file.objectKey : !m.objectKey && m.note === note;
      })
    )
      throw new ApiError(409, "EVIDENCE_DUPLICATE", "Nội dung này đã được ghi nhận.");
    return tx.auditLog.create({
      data: {
        entityType: "RENTAL",
        entityId: id,
        action: "RENTAL_DISPUTE_EVIDENCE",
        actorId: user,
        metadata: {
          role,
          note,
          ...(file ? { objectKey: file.objectKey, mimeType: file.mimeType, fileSize: file.fileSize } : {})
        }
      },
      select: { id: true }
    });
  });
  await notifyRental(id, "rental.dispute.updated");
  res.json(ok(result));
});
export const access = asyncHandler(async (req, res, next) => {
  const { role } = await participant(prisma, String(req.params.id), req.auth!.userId);
  if (role) return next();
  await authorizePermission("rentals.manage", "ADMIN")(req, res, next);
});
export const history = asyncHandler(async (req, res) => {
  const rentalId = String(req.params.id);
  const [rows, refunds, opening, legacy] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where: {
        entityType: "RENTAL",
        entityId: rentalId,
        action: { in: ["RENTAL_DISPUTE_OPENED", "RENTAL_DISPUTE_EVIDENCE", "RENTAL_DISPUTE_RESOLVED"] }
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, action: true, createdAt: true, metadata: true }
    }),
    prisma.refundRequest.findMany({
      where: { rentalId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        status: true,
        amount: true,
        createdAt: true,
        reviewedAt: true,
        rejectionReason: true
      }
    }),
    prisma.rentalStatusLog.findFirst({
      where: { rentalId, toStatus: "DISPUTED" },
      select: { id: true, note: true, createdAt: true }
    }),
    prisma.rentalBooking.findFirst({ where: { id: rentalId, status: "DISPUTED" }, select: { id: true } })
  ]);
  res.set("Cache-Control", "no-store");
  if (req.query.fileId) {
    const file = rows.find((row) => row.id === req.query.fileId && row.action === "RENTAL_DISPUTE_EVIDENCE");
    const key = (file?.metadata as Prisma.JsonObject | undefined)?.objectKey;
    if (typeof key !== "string") throw new ApiError(404, "FILE_NOT_FOUND", "Không tìm thấy tệp trong hồ sơ.");
    res.json(ok({ url: await signedDownloadUrl(key) }));
    return;
  }
  if (!opening && !rows.length && !legacy)
    throw new ApiError(404, "DISPUTE_NOT_FOUND", "Đơn chưa có tranh chấp.");
  if (opening && !rows.some((row) => row.action === "RENTAL_DISPUTE_OPENED"))
    rows.unshift({
      id: opening.id,
      createdAt: opening.createdAt,
      action: "RENTAL_DISPUTE_OPENED",
      metadata: { note: opening.note, role: "CUSTOMER" }
    });
  const events = rows.map(({ metadata, ...row }) => {
    const { objectKey, ...details } = metadata as Prisma.JsonObject;
    return { ...row, ...details, hasFile: !!objectKey };
  });
  res.json(
    ok({ events, version: rows.filter((row) => row.action === "RENTAL_DISPUTE_EVIDENCE").length, refunds })
  );
});
