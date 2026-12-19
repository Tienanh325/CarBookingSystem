import { Prisma } from "@prisma/client";
import type { z } from "zod";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { activeRentalLockWhere, RENTAL_LOCKING_STATUSES } from "../vehicles/vehicle.service";
import {
  driverConflicts,
  vehicleConflicts,
  eventConflicts,
  overlaps,
  type ScheduleEvent
} from "./schedule-conflicts";
import type { conflictCheckSchema, scheduleQuerySchema, resourceQuerySchema } from "./schedule.schemas";
import { removeVehicleBlock, saveVehicleBlock } from "./vehicle-blocks.service";

const vehicleName = (vehicle: { brand: string; model: string; plateNumber: string } | null) =>
  vehicle ? `${vehicle.brand} ${vehicle.model} · ${vehicle.plateNumber}` : "Xe khách / chưa chọn xe";

export async function operationsSchedule(query: z.infer<typeof scheduleQuerySchema>) {
  return prisma.$transaction(
    async (tx) => {
      const now = new Date();
      const maxBuffer =
        (await tx.vehicle.aggregate({ _max: { bufferMinutes: true } }))._max.bufferMinutes ?? 0;
      const margin = maxBuffer * 60000;
      const where: Prisma.RentalBookingWhereInput = {
        ...(query.includeInactive ? {} : activeRentalLockWhere(now)),
        ...(query.vehicleId
          ? {
              AND: [
                { OR: [{ vehicleId: query.vehicleId }, { legs: { some: { vehicleId: query.vehicleId } } }] }
              ]
            }
          : {}),
        ...(query.driverId ? { driverId: query.driverId } : {}),
        pickupAt: { lt: new Date(query.endAt.getTime() + margin) },
        returnAt: { gt: new Date(query.startAt.getTime() - margin) }
      };
      if ((await tx.rentalBooking.count({ where })) > 1000)
        throw new ApiError(
          422,
          "SCHEDULE_TOO_LARGE",
          "Lịch có hơn 1000 đơn. Hãy rút ngắn khoảng ngày hoặc lọc xe/tài xế."
        );
      const rentals = await tx.rentalBooking.findMany({
        where,
        select: {
          id: true,
          bookingCode: true,
          legs: { orderBy: { sequence: "asc" }, include: { vehicle: { select: { bufferMinutes: true } } } },
          pickupAt: true,
          returnAt: true,
          status: true,
          paymentExpiresAt: true,
          vehicleId: true,
          driverId: true,
          vehicle: { select: { brand: true, model: true, plateNumber: true, bufferMinutes: true } },
          driver: { select: { user: { select: { fullName: true } } } }
        },
        orderBy: [{ pickupAt: "asc" }, { id: "asc" }]
      });
      const blockWhere: Prisma.VehicleAvailabilityBlockWhereInput = {
        ...(query.vehicleId
          ? { vehicleId: query.vehicleId }
          : query.driverId
            ? {
                vehicleId: {
                  in: rentals.flatMap((r) =>
                    r.legs.length ? r.legs.map((l) => l.vehicleId) : r.vehicleId ? [r.vehicleId] : []
                  )
                }
              }
            : {}),
        startAt: { lt: new Date(query.endAt.getTime() + margin) },
        endAt: { gt: new Date(query.startAt.getTime() - margin) }
      };
      if ((await tx.vehicleAvailabilityBlock.count({ where: blockWhere })) > 1000)
        throw new ApiError(
          422,
          "SCHEDULE_TOO_LARGE",
          "Lịch có hơn 1000 khoảng bảo dưỡng. Hãy rút ngắn khoảng ngày hoặc lọc xe."
        );
      const blocks = await tx.vehicleAvailabilityBlock.findMany({
        where: blockWhere,
        include: {
          vehicle: { select: { brand: true, model: true, plateNumber: true, bufferMinutes: true } }
        },
        orderBy: [{ startAt: "asc" }, { id: "asc" }]
      });
      const events: ScheduleEvent[] = [
        ...rentals.flatMap((rental) =>
          (rental.legs.length ? rental.legs : [null])
            .filter((l) => !query.vehicleId || !l || l.vehicleId === query.vehicleId)
            .map((leg) => ({
              id: `rental:${rental.id}` + (leg ? ":" + leg.sequence : ""),
              recordId: rental.id,
              kind: "RENTAL" as const,
              startAt: leg?.startAt ?? rental.pickupAt,
              endAt: leg?.endAt ?? rental.returnAt,
              vehicleId: leg?.vehicleId ?? rental.vehicleId,
              driverId: rental.driverId,
              bufferMinutes: leg?.vehicle.bufferMinutes ?? rental.vehicle?.bufferMinutes ?? 0,
              locking:
                (RENTAL_LOCKING_STATUSES as readonly string[]).includes(rental.status) &&
                !(
                  rental.status === "PENDING_PAYMENT" &&
                  rental.paymentExpiresAt &&
                  rental.paymentExpiresAt <= now
                ),
              label: rental.bookingCode + (leg ? " · Chặng " + leg.sequence : ""),
              status: rental.status,
              vehicleLabel: leg?.vehicleLabel ?? vehicleName(rental.vehicle),
              driverLabel: rental.driver?.user.fullName ?? "Chưa phân công / không áp dụng"
            }))
        ),
        ...blocks.map((block) => ({
          id: `block:${block.id}`,
          recordId: block.id,
          kind: "BLOCK" as const,
          startAt: block.startAt,
          endAt: block.endAt,
          vehicleId: block.vehicleId,
          driverId: null,
          bufferMinutes: block.vehicle.bufferMinutes,
          locking: true,
          label: block.reason,
          status: block.reason,
          vehicleLabel: vehicleName(block.vehicle),
          driverLabel: "—",
          note: block.note
        }))
      ].filter((event) =>
        overlaps(event.startAt, event.endAt, query.startAt, query.endAt, event.bufferMinutes)
      );
      events.sort((a, b) => a.startAt.getTime() - b.startAt.getTime() || a.id.localeCompare(b.id));
      return {
        startAt: query.startAt,
        endAt: query.endAt,
        generatedAt: now,
        events,
        conflicts: eventConflicts(events)
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
  );
}

export async function checkSchedule(input: z.infer<typeof conflictCheckSchema>) {
  return prisma.$transaction(
    async (tx) => {
      if (input.excludeRentalId) {
        const rental = await tx.rentalBooking.findUnique({ where: { id: input.excludeRentalId } });
        if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn cần điều phối");
      }
      let bufferMinutes = 0;
      let vehicleResult: Awaited<ReturnType<typeof vehicleConflicts>> = { rentals: [], blocks: [] };
      if (input.vehicleId) {
        const vehicle = await tx.vehicle.findUnique({ where: { id: input.vehicleId } });
        if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Không tìm thấy xe");
        if (
          input.excludeBlockId &&
          !(await tx.vehicleAvailabilityBlock.findFirst({
            where: { id: input.excludeBlockId, vehicleId: input.vehicleId }
          }))
        )
          throw new ApiError(404, "BLOCK_NOT_FOUND", "Không tìm thấy lịch chặn trên xe này");
        bufferMinutes = vehicle.bufferMinutes;
        vehicleResult = await vehicleConflicts(
          tx,
          vehicle.id,
          input.startAt,
          input.endAt,
          bufferMinutes,
          input
        );
      }
      if (input.driverId && !(await tx.driverProfile.findUnique({ where: { id: input.driverId } })))
        throw new ApiError(404, "DRIVER_NOT_FOUND", "Không tìm thấy tài xế");
      const driverRentals = input.driverId
        ? await driverConflicts(tx, input.driverId, input.startAt, input.endAt, input.excludeRentalId)
        : [];
      return {
        available: !vehicleResult.rentals.length && !vehicleResult.blocks.length && !driverRentals.length,
        bufferMinutes,
        vehicleRentals: vehicleResult.rentals,
        blocks: vehicleResult.blocks,
        driverRentals
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
  );
}

export async function scheduleResources(query: z.infer<typeof resourceQuerySchema>) {
  const search = query.search;
  return prisma.$transaction(
    async (tx) => {
      const take = 50;
      if (query.kind === "vehicle") {
        const where = search
          ? {
              OR: [
                { plateNumber: { contains: search } },
                { brand: { contains: search } },
                { model: { contains: search } }
              ]
            }
          : {};
        const total = await tx.vehicle.count({ where });
        const page = Math.min(query.page, Math.max(1, Math.ceil(total / take)));
        const rows = await tx.vehicle.findMany({
          where,
          select: { id: true, brand: true, model: true, plateNumber: true },
          orderBy: { id: "asc" },
          skip: (page - 1) * take,
          take
        });
        return {
          items: rows.map((row) => ({ id: row.id, label: vehicleName(row) })),
          total,
          page,
          limit: take
        };
      }
      const where: Prisma.DriverProfileWhereInput = search
        ? { user: { fullName: { contains: search } } }
        : {};
      const total = await tx.driverProfile.count({ where });
      const page = Math.min(query.page, Math.max(1, Math.ceil(total / take)));
      const rows = await tx.driverProfile.findMany({
        where,
        select: { id: true, verificationStatus: true, user: { select: { fullName: true } } },
        orderBy: { id: "asc" },
        skip: (page - 1) * take,
        take
      });
      return {
        items: rows.map((row) => ({ id: row.id, label: `${row.user.fullName} (${row.verificationStatus})` })),
        total,
        page,
        limit: take
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
  );
}

export async function updateMaintenance(
  actorId: string,
  blockId: string,
  input: Parameters<typeof saveVehicleBlock>[2]
) {
  const block = await prisma.vehicleAvailabilityBlock.findUnique({ where: { id: blockId } });
  if (!block) throw new ApiError(404, "BLOCK_NOT_FOUND", "Không tìm thấy lịch chặn");
  return saveVehicleBlock(actorId, block.vehicleId, input, { blockId });
}
export async function deleteMaintenance(actorId: string, blockId: string) {
  const block = await prisma.vehicleAvailabilityBlock.findUnique({ where: { id: blockId } });
  if (!block) throw new ApiError(404, "BLOCK_NOT_FOUND", "Không tìm thấy lịch chặn");
  return removeVehicleBlock(actorId, block.vehicleId, blockId);
}
