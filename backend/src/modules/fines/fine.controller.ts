import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { asyncHandler } from "../../utils/async-handler";
import { ok } from "../../utils/response";
import { ApiError } from "../../utils/api-error";
import { uploadEvidence } from "../../integrations/evidence";
import { signedDownloadUrl } from "../../integrations/object-storage.service";
import { rights, scope, deny, tripInfo, writeFine } from "./fine.service";
import { queueQuery, type Stage } from "./fine-policy";

export const upload = asyncHandler(async (req, res) => {
  const id = String(req.params.id),
    user = req.auth!.userId,
    kind = req.params.kind as Stage;
  const { manage, canOpen, role } = await tripInfo(prisma, id, user, await rights(user));
  if (kind === "NOTICE" ? !canOpen : kind === "ADVANCE" ? !manage : !role) deny();
  if (
    (kind === "APPEAL" || kind === "PAYMENT") &&
    !(await prisma.trafficFine.count({
      where: {
        rentalId: id,
        responsible: role,
        status: { in: kind === "PAYMENT" ? ["ACCEPTED"] : ["NOTIFIED", "ACCEPTED"] }
      }
    }))
  )
    deny();
  const receipt = await uploadEvidence(
    scope(id, user, kind),
    req.body,
    req.header("content-type") ?? "",
    true
  );
  res.set("Cache-Control", "no-store").json(ok(receipt));
});
export const create = asyncHandler(async (req, res) => {
  res.json(ok(await writeFine(String(req.params.id), req.auth!.userId, { notice: req.body })));
});
export const act = asyncHandler(async (req, res) => {
  res.json(
    ok(
      await writeFine(String(req.params.id), req.auth!.userId, {
        fineId: String(req.params.fineId),
        cmd: req.body
      })
    )
  );
});

export const inspect = asyncHandler(async (req, res) => {
  const rentalId = String(req.params.id),
    user = req.auth!.userId;
  const { trip, role, manage, finance, canOpen } = await tripInfo(prisma, rentalId, user, await rights(user));
  res.set("Cache-Control", "no-store");
  const where: Prisma.TrafficFineWhereInput = {
    rentalId,
    ...(role && role !== "OWNER" ? { status: { not: "VERIFY" } } : {})
  };
  if (req.query.fileId) {
    const event = await prisma.trafficFineEvent.findFirst({
      where: { id: String(req.query.fileId), fine: where },
      select: { objectKey: true, actorId: true, action: true }
    });
    if (!event?.objectKey || (event.action === "SUBMIT_RECEIPT" && role && event.actorId !== user))
      throw new ApiError(404, "FINE_FILE", "Không tìm thấy chứng từ thuộc quyền xem.");
    res.json(ok({ url: await signedDownloadUrl(event.objectKey) }));
    return;
  }
  const fines = await prisma.trafficFine.findMany({
    where,
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    include: { events: { orderBy: { version: "asc" } } }
  });
  const items = fines.map((f) => {
    const { events, noticeKey: _noticeKey, ownerLedgerId, customerLedgerId, paymentRef, ...details } = f;
    const privateRef = !role || role === f.responsible;
    return {
      ...details,
      paymentRef: privateRef ? paymentRef : null,
      customerLedgerId: !role || role === "CUSTOMER" ? customerLedgerId : null,
      ownerLedgerId: !role || role === "OWNER" ? ownerLedgerId : null,
      events: events.map(({ actorId, objectKey, reference, ...e }) => ({
        ...e,
        reference: !role || role === e.responsible ? reference : null,
        hasFile: !!objectKey && (e.action !== "SUBMIT_RECEIPT" || !role || user === actorId)
      }))
    };
  });
  res.json(
    ok({
      items,
      role,
      manage,
      finance,
      canOpen,
      bookingCode: trip.bookingCode,
      rentalMode: trip.rentalMode,
      hasOwner: !!trip.owner,
      hasDriver: !!trip.driver,
      priorCharges: trip.extraCharges,
      actualStartAt: trip.actualStartAt,
      actualReturnAt: trip.actualReturnAt,
      plateNumber: trip.vehicle?.plateNumber,
      legs: trip.legs
    })
  );
});

export function list(admin: boolean) {
  return asyncHandler(async (req, res) => {
    const user = req.auth!.userId;
    if (admin) {
      const access = await rights(user);
      if (!access.manage && !access.finance) deny();
    }
    const { page, status, search } = queueQuery.parse(req.query);
    const where: Prisma.TrafficFineWhereInput = {
      AND: [
        ...(admin
          ? []
          : [
              {
                OR: [
                  { rental: { owner: { userId: user } } },
                  {
                    status: { not: "VERIFY" as const },
                    rental: { OR: [{ customerId: user }, { driver: { userId: user } }] }
                  }
                ]
              }
            ]),
        ...(status ? [{ status }] : []),
        ...(search
          ? [
              {
                OR: [
                  { plateNumber: { contains: search } },
                  { noticeNo: { contains: search } },
                  { rental: { bookingCode: { contains: search } } }
                ]
              }
            ]
          : [])
      ]
    };
    const limit = 10;
    const [items, total, summary] = await prisma.$transaction([
      prisma.trafficFine.findMany({
        where,
        select: {
          id: true,
          noticeNo: true,
          rentalId: true,
          plateNumber: true,
          status: true,
          amount: true,
          dueAmount: true,
          occurredAt: true,
          responsible: true,
          payee: true,
          paymentMethod: true,
          rental: { select: { bookingCode: true } }
        },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        take: limit,
        skip: (page - 1) * limit
      }),
      prisma.trafficFine.count({ where }),
      prisma.trafficFine.groupBy({
        by: ["status", "paymentMethod"],
        orderBy: { status: "asc" },
        where,
        _sum: { dueAmount: true },
        _count: true
      })
    ]);
    res.set("Cache-Control", "no-store").json(ok({ items, total, limit, page, summary }));
  });
}
