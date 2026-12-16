import { Prisma, type BlockReason } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { emitAdmin, emitToUser } from "../../realtime/socket";
import { vehicleConflicts } from "./schedule-conflicts";

type BlockInput = { startAt: Date; endAt: Date; reason: BlockReason; note?: string };
export async function saveVehicleBlock(
  actorId: string,
  vehicleId: string,
  input: BlockInput,
  options: { ownerId?: string; blockId?: string } = {}
) {
  if (!(input.endAt > input.startAt))
    throw new ApiError(422, "BLOCK_TIME_INVALID", "Giờ kết thúc phải sau giờ bắt đầu");
  const result = await prisma.$transaction(
    async (tx) => {
      const vehicle = await tx.vehicle.findFirst({
        where: { id: vehicleId, ...(options.ownerId ? { ownerId: options.ownerId } : {}) }
      });
      if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Không tìm thấy xe");
      const locked = await tx.vehicle.update({ where: { id: vehicleId }, data: { updatedAt: new Date() } });
      if (options.ownerId && locked.ownerId !== options.ownerId)
        throw new ApiError(404, "VEHICLE_NOT_FOUND", "Không tìm thấy xe");
      const previous = options.blockId
        ? await tx.vehicleAvailabilityBlock.findFirst({ where: { id: options.blockId, vehicleId } })
        : null;
      if (options.blockId && !previous)
        throw new ApiError(404, "BLOCK_NOT_FOUND", "Không tìm thấy lịch chặn");
      const conflicts = await vehicleConflicts(
        tx,
        vehicleId,
        input.startAt,
        input.endAt,
        locked.bufferMinutes,
        { kind: "BLOCK", excludeBlockId: options.blockId }
      );
      if (conflicts.rentals.length)
        throw new ApiError(
          409,
          "BLOCK_CONFLICTS_WITH_BOOKING",
          `Trùng lịch đơn thuê ${conflicts.rentals[0].bookingCode}`,
          conflicts
        );
      if (conflicts.blocks.length)
        throw new ApiError(
          409,
          "BLOCK_SCHEDULE_CONFLICT",
          "Trùng lịch bảo dưỡng hoặc lịch chặn đã có",
          conflicts
        );
      const block = previous
        ? await tx.vehicleAvailabilityBlock.update({
            where: { id: previous.id },
            data: { ...input, note: input.note ?? null }
          })
        : await tx.vehicleAvailabilityBlock.create({ data: { vehicleId, createdById: actorId, ...input } });
      await tx.auditLog.create({
        data: {
          actorId,
          action: previous ? "VEHICLE_BLOCK_UPDATED" : "VEHICLE_BLOCK_CREATED",
          entityType: "VEHICLE_BLOCK",
          entityId: block.id,
          metadata: JSON.parse(JSON.stringify({ previous, block }))
        }
      });
      return block;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );
  await publishBlockChange(vehicleId);
  return result;
}
export async function removeVehicleBlock(
  actorId: string,
  vehicleId: string,
  blockId: string,
  ownerId?: string
) {
  await prisma.$transaction(
    async (tx) => {
      const vehicle = await tx.vehicle.findFirst({
        where: { id: vehicleId, ...(ownerId ? { ownerId } : {}) }
      });
      if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Không tìm thấy xe");
      const locked = await tx.vehicle.update({ where: { id: vehicleId }, data: { updatedAt: new Date() } });
      if (ownerId && locked.ownerId !== ownerId)
        throw new ApiError(404, "VEHICLE_NOT_FOUND", "Không tìm thấy xe");
      const block = await tx.vehicleAvailabilityBlock.findFirst({ where: { id: blockId, vehicleId } });
      if (!block) throw new ApiError(404, "BLOCK_NOT_FOUND", "Không tìm thấy lịch chặn");
      await tx.vehicleAvailabilityBlock.delete({ where: { id: blockId } });
      await tx.auditLog.create({
        data: {
          actorId,
          action: "VEHICLE_BLOCK_DELETED",
          entityType: "VEHICLE_BLOCK",
          entityId: blockId,
          metadata: JSON.parse(JSON.stringify(block))
        }
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );
  await publishBlockChange(vehicleId);
  return { deleted: true };
}
async function publishBlockChange(vehicleId: string) {
  emitAdmin();
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    include: { owner: { select: { userId: true } } }
  });
  if (vehicle?.owner) emitToUser(vehicle.owner.userId, "schedule.updated", { vehicleId });
}
