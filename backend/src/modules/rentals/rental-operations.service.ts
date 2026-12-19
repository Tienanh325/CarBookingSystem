import { queueRentalPdfs } from "./rental-pdf-queue";
import { checkEnd, currentLeg, recordTransfer, swapLeg, type Transfer, type Handover } from "./rental-legs";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { emitAdmin, emitRentalUpdate } from "../../realtime/socket";
import { ApiError } from "../../utils/api-error";
import type { RoleName } from "../../utils/roles";
import { verifyCustomerSelfDriveKyc } from "../kyc/kyc.service";
import { settleCancelledRentalPayment } from "../wallets/wallet.service";
import { assertVehicleAvailableTx, getRentalById } from "./rental.service";
import {
  beforeHandover,
  noShowEligible,
  operationsPolicy,
  responseDeadline
} from "./rental-operations.policy";

const isolationLevel = Prisma.TransactionIsolationLevel.ReadCommitted;
async function publishOperations(id: string) {
  const rental = await prisma.rentalBooking.findUnique({
    where: { id },
    select: {
      id: true,
      customerId: true,
      owner: { select: { userId: true } },
      driver: { select: { userId: true } }
    }
  });
  if (!rental) return;
  emitRentalUpdate(rental, "rental.operations.updated", { rentalId: id });
  emitAdmin();
}
async function lockRental(tx: Prisma.TransactionClient, id: string) {
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM rental_bookings WHERE id = ${id} FOR UPDATE`;
  if (!locked.length) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê");
  return tx.rentalBooking.findUniqueOrThrow({ where: { id }, include: { vehicle: true } });
}
async function audit(
  tx: Prisma.TransactionClient,
  rentalId: string,
  actorId: string | null,
  action: string,
  metadata: Prisma.InputJsonObject
) {
  await queueRentalPdfs(tx, rentalId, "bundle");
  await tx.auditLog.create({ data: { actorId, action, entityType: "RENTAL", entityId: rentalId, metadata } });
}

export async function rentalOperations(id: string, actor: { userId: string; roles: RoleName[] }) {
  const rental = await getRentalById(id, actor.userId, actor.roles);
  const items = await prisma.rentalOperation.findMany({
    where: { rentalId: id },
    orderBy: { createdAt: "desc" }
  });
  return {
    items,
    policy: operationsPolicy,
    isCustomer: rental.customerId === actor.userId,
    status: rental.status,
    canReplace:
      !!rental.vehicleId &&
      (beforeHandover(rental.status)
        ? !rental.actualStartAt &&
          rental.pickupAt > new Date() &&
          !rental.inspections.some((i) => i.type === "CHECK_IN")
        : rental.status === "IN_RENTAL" && !!rental.actualStartAt && rental.returnAt > new Date()),
    legs: rental.legs
  };
}
export async function operationQueue(page: number) {
  return prisma.$transaction(async (tx) => {
    const where = { status: "PENDING" };
    const total = await tx.rentalOperation.count({ where });
    const items = await tx.rentalOperation.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: (page - 1) * 20,
      take: 20,
      include: { rental: { select: { bookingCode: true, status: true } } }
    });
    return { items, total, page, limit: 20 };
  });
}

export async function confirmNoShow(id: string, actorId: string, reason: string, now = new Date()) {
  const result = await prisma.$transaction(
    async (tx) => {
      const rental = await lockRental(tx, id);
      const existing = await tx.rentalOperation.findUnique({ where: { dedupeKey: `${id}:NO_SHOW` } });
      if (existing?.status === "RESOLVED" && existing.resolvedById && rental.status === "CANCELLED_BY_SYSTEM")
        return existing;
      if (!noShowEligible(rental, now))
        throw new ApiError(
          409,
          "NO_SHOW_NOT_ELIGIBLE",
          "Chưa quá 60 phút nhận xe hoặc đơn đã bàn giao/không còn hiệu lực"
        );
      const confirmedInspection = await tx.rentalInspection.findFirst({
        where: { rentalId: id, type: "CHECK_IN", customerConfirmedAt: { not: null } }
      });
      if (confirmedInspection) throw new ApiError(409, "ALREADY_HANDED_OVER", "Đơn đã xác nhận bàn giao");
      await tx.rentalBooking.update({
        where: { id },
        data: {
          status: "CANCELLED_BY_SYSTEM",
          cancelledAt: now,
          cancelReason: `Khách không đến nhận: ${reason}`,
          cancellationFee: 0,
          finalTotal: 0,
          depositRefundedAmount: rental.depositHeldAmount
        }
      });
      await tx.promotionUsage.deleteMany({ where: { rentalId: id } });
      await settleCancelledRentalPayment(tx, id, 0, actorId);
      await tx.rentalOperation.updateMany({
        where: { rentalId: id, status: "PENDING" },
        data: { status: "EXPIRED", resolvedAt: now, resolution: "Đơn đã hủy do khách không đến" }
      });
      const operation = await tx.rentalOperation.upsert({
        where: { dedupeKey: `${id}:NO_SHOW` },
        create: {
          rentalId: id,
          kind: "NO_SHOW",
          dedupeKey: `${id}:NO_SHOW`,
          reason,
          status: "RESOLVED",
          payload: { policyVersion: 1, cancellationFee: 0 },
          createdById: actorId,
          resolvedById: actorId,
          resolvedAt: now
        },
        update: { status: "RESOLVED", reason, resolvedById: actorId, resolvedAt: now }
      });
      await tx.rentalStatusLog.create({
        data: {
          rentalId: id,
          fromStatus: rental.status,
          toStatus: "CANCELLED_BY_SYSTEM",
          changedById: actorId,
          note: `Xác minh không đến nhận xe: ${reason}`
        }
      });
      await audit(tx, id, actorId, "RENTAL_NO_SHOW_CONFIRMED", {
        operationId: operation.id,
        reason,
        cancellationFee: 0
      });
      await tx.notification.create({
        data: {
          userId: rental.customerId,
          title: `Đơn ${rental.bookingCode} đã hủy do không đến nhận`,
          body: "Điều hành đã xác minh và hủy đơn, không thu phí phạt. Xem xử lý và thanh toán trong đơn.",
          data: { rentalId: id, url: "/customer" }
        }
      });
      return operation;
    },
    { isolationLevel }
  );
  await publishOperations(id);
  return result;
}

async function checkReplacement(
  tx: Prisma.TransactionClient,
  rental: Awaited<ReturnType<typeof lockRental>>,
  vehicleId: string,
  now: Date,
  handover?: Transfer
) {
  const underway = rental.status === "IN_RENTAL" && !!rental.actualStartAt && rental.returnAt > now;
  if (
    !!handover !== underway ||
    (!underway && (!beforeHandover(rental.status) || rental.actualStartAt || rental.pickupAt <= now)) ||
    !rental.vehicleId ||
    !rental.vehicle
  )
    throw new ApiError(
      409,
      "REPLACEMENT_INVALID_STATUS",
      "Chỉ đổi xe trước giờ nhận hoặc khi đang thuê còn thời hạn và có biên bản đổi xe."
    );
  if (handover) {
    const leg = await currentLeg(tx, rental.id, rental.vehicleId, rental.actualStartAt!);
    checkEnd(leg.startAt, leg.startKm, now, handover.outgoing.km);
  }
  if (
    !underway &&
    (await tx.rentalInspection.findFirst({ where: { rentalId: rental.id, type: "CHECK_IN" } }))
  )
    throw new ApiError(
      409,
      "REPLACEMENT_INSPECTION_EXISTS",
      "Đã lập biên bản xe cũ; cần xử lý bàn giao trước khi đổi xe"
    );
  if (vehicleId === rental.vehicleId)
    throw new ApiError(422, "REPLACEMENT_SAME_VEHICLE", "Chọn xe khác xe hiện tại");
  // Order both resource locks consistently, including when two rentals swap vehicles.
  for (const id of [rental.vehicleId, vehicleId].sort()) {
    const count = await tx.vehicle.updateMany({ where: { id }, data: { updatedAt: now } });
    if (!count.count) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Không tìm thấy xe thay thế");
  }
  const vehicle = await tx.vehicle.findUniqueOrThrow({
    where: { id: vehicleId },
    include: { vehicleType: true, owner: true }
  });
  if (
    !vehicle.isActive ||
    vehicle.registrationStatus !== "APPROVED" ||
    vehicle.ownerId !== rental.ownerId ||
    vehicle.ownershipType !== rental.vehicle.ownershipType ||
    vehicle.vehicleTypeId !== rental.vehicle.vehicleTypeId ||
    vehicle.seats < rental.vehicle.seats ||
    (vehicle.supportedModes !== "BOTH" && vehicle.supportedModes !== rental.rentalMode) ||
    (vehicle.owner && vehicle.owner.verificationStatus !== "APPROVED") ||
    (rental.pickupMethod === "DELIVERY" && !vehicle.supportsDelivery)
  )
    throw new ApiError(
      409,
      "REPLACEMENT_INCOMPATIBLE",
      "Xe phải được duyệt, cùng chủ/loại xe, đủ số chỗ và hỗ trợ dịch vụ đã đặt"
    );
  if (rental.rentalMode === "SELF_DRIVE")
    await verifyCustomerSelfDriveKyc(
      rental.customerId,
      vehicle.vehicleType.requiredLicenseClass,
      rental.returnAt,
      tx
    );
  await assertVehicleAvailableTx(
    tx,
    vehicle.id,
    underway ? now : rental.pickupAt,
    rental.returnAt,
    vehicle.bufferMinutes,
    rental.id
  );
  return vehicle;
}

export async function proposeReplacement(
  id: string,
  actorId: string,
  input: { vehicleId: string; reason: string; handover?: Handover },
  now = new Date()
) {
  const result = await prisma.$transaction(
    async (tx) => {
      const rental = await lockRental(tx, id);
      const pending = await tx.rentalOperation.findFirst({
        where: { rentalId: id, kind: "VEHICLE_CHANGE", status: "PENDING" }
      });
      if (
        pending &&
        pending.deadlineAt &&
        pending.deadlineAt > now &&
        !!(pending.payload as { handover?: Transfer }).handover === (rental.status === "IN_RENTAL")
      ) {
        const previous = pending.payload as { newVehicleId: string; handover?: Transfer };
        const match = (side: "incoming" | "outgoing") =>
          previous.handover?.[side].km === input.handover?.[side].km &&
          previous.handover?.[side].fuel === input.handover?.[side].fuel &&
          previous.handover?.[side].photoKey === input.handover?.[side].photo.key;
        if (
          previous.newVehicleId === input.vehicleId &&
          pending.reason === input.reason &&
          previous.handover?.location === input.handover?.location &&
          match("incoming") &&
          match("outgoing")
        )
          return pending;
        throw new ApiError(409, "REPLACEMENT_PENDING", "Đang có đề nghị đổi xe chờ khách phản hồi");
      }
      if (pending)
        await tx.rentalOperation.update({
          where: { id: pending.id },
          data: { status: "EXPIRED", resolvedAt: now }
        });
      const handover = input.handover ? recordTransfer(id, actorId, input.handover) : undefined;
      if (handover) {
        const past = await tx.rentalOperation.findMany({
          where: { rentalId: id, kind: "VEHICLE_CHANGE", status: "APPROVED" },
          select: { payload: true }
        });
        if (
          past.some((row) => {
            const old = (row.payload as { handover?: Transfer }).handover;
            return (
              old &&
              (old.incoming.photoKey === handover.incoming.photoKey ||
                old.outgoing.photoKey === handover.outgoing.photoKey)
            );
          })
        )
          throw new ApiError(409, "SWAP_PHOTO_USED", "Cần ảnh mới cho lần bàn giao này.");
      }
      const vehicle = await checkReplacement(tx, rental, input.vehicleId, now, handover);
      const label = (v: { brand: string; model: string; plateNumber: string }) =>
        `${v.brand} ${v.model} – ${v.plateNumber}`;
      const operation = await tx.rentalOperation.create({
        data: {
          rentalId: id,
          kind: "VEHICLE_CHANGE",
          dedupeKey: randomUUID(),
          reason: input.reason,
          createdById: actorId,
          deadlineAt: new Date(
            Math.min(
              (handover ? rental.returnAt : rental.pickupAt).getTime(),
              now.getTime() + operationsPolicy.replacementResponseMinutes * 60_000
            )
          ),
          payload: {
            oldVehicleId: rental.vehicleId!,
            newVehicleId: vehicle.id,
            oldVehicle: label(rental.vehicle!),
            newVehicle: label(vehicle),
            pickupAt: rental.pickupAt.toISOString(),
            returnAt: rental.returnAt.toISOString(),
            ...(handover ? { handover } : {}),
            policyVersion: handover ? 2 : 1,
            priceUnchanged: true
          }
        }
      });
      await audit(tx, id, actorId, "RENTAL_REPLACEMENT_PROPOSED", {
        operationId: operation.id,
        newVehicleId: vehicle.id
      });
      await tx.notification.create({
        data: {
          userId: rental.customerId,
          title: `Đề nghị đổi xe cho đơn ${rental.bookingCode}`,
          body: "Mở chuyến đi để xem xe thay thế và đồng ý hoặc từ chối trước hạn. Giá đã chốt được giữ nguyên.",
          data: { rentalId: id, url: "/customer" }
        }
      });
      return operation;
    },
    { isolationLevel }
  );
  await publishOperations(id);
  return result;
}
export async function respondReplacement(
  id: string,
  operationId: string,
  customerId: string,
  accept: boolean,
  now = new Date()
) {
  const result = await prisma.$transaction(
    async (tx) => {
      const rental = await lockRental(tx, id);
      if (rental.customerId !== customerId)
        throw new ApiError(403, "RENTAL_ACCESS_DENIED", "Chỉ khách thuê được phản hồi đổi xe");
      const operation = await tx.rentalOperation.findFirst({
        where: { id: operationId, rentalId: id, kind: "VEHICLE_CHANGE" }
      });
      if (!operation) throw new ApiError(404, "OPERATION_NOT_FOUND", "Không tìm thấy đề nghị");
      const decision = accept ? "APPROVED" : "REJECTED";
      if (operation.status === decision) return operation;
      if (operation.status !== "PENDING")
        throw new ApiError(409, "OPERATION_ALREADY_RESOLVED", "Đề nghị đã được xử lý");
      if (!operation.deadlineAt || operation.deadlineAt <= now)
        throw new ApiError(
          409,
          "REPLACEMENT_EXPIRED",
          "Đề nghị đã hết hạn; yêu cầu quản trị lập đề nghị mới"
        );
      if (accept) {
        const payload = operation.payload as {
          oldVehicleId: string;
          oldVehicle: string;
          newVehicle: string;
          handover?: Transfer;
          newVehicleId: string;
          pickupAt: string;
          returnAt: string;
        };
        if (
          payload.oldVehicleId !== rental.vehicleId ||
          payload.pickupAt !== rental.pickupAt.toISOString() ||
          payload.returnAt !== rental.returnAt.toISOString()
        )
          throw new ApiError(409, "REPLACEMENT_STALE", "Đơn đã thay đổi. Cần đề nghị đổi xe mới");
        const replacement = await checkReplacement(tx, rental, payload.newVehicleId, now, payload.handover);
        if (
          payload.newVehicle !==
          [replacement.brand, replacement.model].join(" ") + " – " + replacement.plateNumber
        )
          throw new ApiError(409, "REPLACEMENT_STALE", "Thông tin xe đã đổi. Hãy lập đề nghị mới.");
        if (payload.handover)
          await swapLeg(tx, id, rental.vehicle!, rental.actualStartAt!, now, {
            ...payload,
            handover: payload.handover
          });
        await tx.rentalBooking.update({ where: { id }, data: { vehicleId: payload.newVehicleId } });
        await tx.rentalStatusLog.create({
          data: {
            rentalId: id,
            fromStatus: rental.status,
            toStatus: rental.status,
            changedById: customerId,
            note: `Khách đồng ý đổi xe (${operation.id}), giữ nguyên giá và điểm giao nhận`
          }
        });
      }
      const updated = await tx.rentalOperation.update({
        where: { id: operationId },
        data: { status: decision, resolvedById: customerId, resolvedAt: now }
      });
      await audit(tx, id, customerId, `RENTAL_REPLACEMENT_${decision}`, { operationId });
      return updated;
    },
    { isolationLevel }
  );
  await publishOperations(id);
  return result;
}

export async function resolveResponseTimeout(id: string, operationId: string, actorId: string, note: string) {
  const result = await prisma.$transaction(
    async (tx) => {
      await lockRental(tx, id);
      const item = await tx.rentalOperation.findFirst({
        where: { id: operationId, rentalId: id, kind: "RESPONSE_TIMEOUT" }
      });
      if (!item) throw new ApiError(404, "OPERATION_NOT_FOUND", "Không tìm thấy việc quá hạn phản hồi");
      if (item.status !== "PENDING") return item;
      const updated = await tx.rentalOperation.update({
        where: { id: operationId },
        data: { status: "RESOLVED", resolution: note, resolvedById: actorId, resolvedAt: new Date() }
      });
      await audit(tx, id, actorId, "RENTAL_RESPONSE_TIMEOUT_RESOLVED", { operationId, note });
      return updated;
    },
    { isolationLevel }
  );
  await publishOperations(id);
  return result;
}

export async function processOperationDeadlines(now = new Date()) {
  // Cursor batches bound memory without silently skipping the tail of the queue.
  let cursor: string | undefined;
  let created = 0;
  let expired = 0;
  while (true) {
    const rows = await prisma.rentalBooking.findMany({
      where: {
        OR: [
          { status: { in: ["PENDING_CONFIRMATION", "READY_FOR_HANDOVER", "RETURN_INSPECTION"] } },
          {
            status: { in: ["CONFIRMED", "DRIVER_ASSIGNED"] },
            pickupAt: { lte: new Date(now.getTime() - operationsPolicy.noShowGraceMinutes * 60_000) },
            actualStartAt: null
          },
          { status: { in: ["IN_RENTAL", "OVERDUE"] }, extensions: { some: { status: "PENDING" } } },
          { operations: { some: { status: "PENDING" } } }
        ]
      },
      select: { id: true },
      orderBy: { id: "asc" },
      take: 100,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
    });
    if (!rows.length) break;
    for (const row of rows) {
      const counts = await prisma.$transaction(
        async (tx) => {
          const rental = await lockRental(tx, row.id);
          let added = 0;
          const expiredChanges = await tx.rentalOperation.updateMany({
            where: {
              rentalId: row.id,
              kind: "VEHICLE_CHANGE",
              status: "PENDING",
              ...((beforeHandover(rental.status) && !rental.actualStartAt) || rental.status === "IN_RENTAL"
                ? { deadlineAt: { lte: now } }
                : {})
            },
            data: {
              status: "EXPIRED",
              resolvedAt: now,
              resolution: "Đã hết hạn hoặc đơn không còn đủ điều kiện đổi xe"
            }
          });
          const latest = await tx.rentalStatusLog.findFirst({
            where: {
              rentalId: row.id,
              toStatus: rental.status,
              OR: [{ fromStatus: null }, { fromStatus: { not: rental.status } }]
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }]
          });
          const enteredAt = latest?.createdAt ?? rental.createdAt;
          const due = responseDeadline(rental.status, enteredAt, rental.pickupAt);
          const candidates: {
            key: string;
            kind: string;
            reason: string;
            due: Date;
            payload: Prisma.InputJsonObject;
          }[] = [];
          if (due && due <= now)
            candidates.push({
              key: `${row.id}:RESPONSE:${rental.status}:${latest?.id ?? "initial"}`,
              kind: "RESPONSE_TIMEOUT",
              reason: `Quá hạn phản hồi ở trạng thái ${rental.status}`,
              due,
              payload: { status: rental.status, policyVersion: 1 }
            });
          if (noShowEligible(rental, now))
            candidates.push({
              key: `${row.id}:NO_SHOW`,
              kind: "NO_SHOW",
              reason: "Quá giờ nhận xe, cần liên hệ và xác minh khách không đến",
              due: new Date(rental.pickupAt.getTime() + operationsPolicy.noShowGraceMinutes * 60_000),
              payload: { policyVersion: 1 }
            });
          const extensions = await tx.rentalExtension.findMany({
            where: { rentalId: row.id, status: "PENDING" }
          });
          for (const ext of extensions) {
            const deadline = new Date(
              Math.min(
                ext.createdAt.getTime() + operationsPolicy.extensionResponseMinutes * 60_000,
                ext.previousReturnAt.getTime()
              )
            );
            if (deadline <= now && ["IN_RENTAL", "OVERDUE"].includes(rental.status))
              candidates.push({
                key: `${row.id}:EXTENSION:${ext.id}`,
                kind: "RESPONSE_TIMEOUT",
                reason: "Chủ xe quá hạn phản hồi gia hạn",
                due: deadline,
                payload: { extensionId: ext.id, policyVersion: 1 }
              });
          }
          const keys = candidates.map((c) => c.key);
          const resolved = await tx.rentalOperation.updateMany({
            where: {
              rentalId: row.id,
              status: "PENDING",
              kind: { in: ["NO_SHOW", "RESPONSE_TIMEOUT"] },
              dedupeKey: { notIn: keys }
            },
            data: {
              status: "RESOLVED",
              resolvedAt: now,
              resolution: "Điều kiện chờ phản hồi không còn hiệu lực"
            }
          });
          for (const c of candidates) {
            if (await tx.rentalOperation.findUnique({ where: { dedupeKey: c.key } })) continue;
            const operation = await tx.rentalOperation.create({
              data: {
                rentalId: row.id,
                kind: c.kind,
                dedupeKey: c.key,
                reason: c.reason,
                deadlineAt: c.due,
                payload: c.payload
              }
            });
            await audit(tx, row.id, null, "RENTAL_OPERATION_ESCALATED", {
              operationId: operation.id,
              kind: c.kind
            });
            added++;
          }
          return { added, expired: expiredChanges.count, resolved: resolved.count };
        },
        { isolationLevel }
      );
      created += counts.added;
      expired += counts.expired;
      if (counts.added || counts.expired || counts.resolved) await publishOperations(row.id);
    }
    cursor = rows[rows.length - 1].id;
  }
  return { created, expired };
}
