import type { Prisma } from "@prisma/client";
import { activeRentalLockWhere } from "../vehicles/vehicle.service";

export function overlaps(start: Date, end: Date, otherStart: Date, otherEnd: Date, bufferMinutes = 0) {
  const buffer = bufferMinutes * 60000;
  return start.getTime() < otherEnd.getTime() + buffer && end.getTime() + buffer > otherStart.getTime();
}

export async function vehicleConflicts(
  tx: Prisma.TransactionClient,
  vehicleId: string,
  startAt: Date,
  endAt: Date,
  bufferMinutes: number,
  options: { kind?: "RENTAL" | "BLOCK"; excludeRentalId?: string; excludeBlockId?: string } = {}
) {
  const buffer = bufferMinutes * 60000;
  const bookings = await tx.rentalBooking.findMany({
    where: {
      vehicleId,
      ...activeRentalLockWhere(),
      ...(options.excludeRentalId ? { id: { not: options.excludeRentalId } } : {}),
      pickupAt: { lt: new Date(endAt.getTime() + buffer) },
      returnAt: { gt: new Date(startAt.getTime() - buffer) }
    },
    select: {
      id: true,
      bookingCode: true,
      pickupAt: true,
      returnAt: true,
      legs: { select: { startAt: true }, orderBy: { sequence: "desc" }, take: 1 }
    },
    orderBy: [{ pickupAt: "asc" }, { id: "asc" }]
  });
  const rentals = bookings
    .map(({ legs, ...booking }) => ({ ...booking, pickupAt: legs[0]?.startAt ?? booking.pickupAt }))
    .filter((row) => row.pickupAt.getTime() < endAt.getTime() + buffer);
  const history = await tx.rentalLeg.findMany({
    where: {
      vehicleId,
      startAt: { lt: new Date(endAt.getTime() + buffer) },
      endAt: { gt: new Date(startAt.getTime() - buffer) },
      ...(options.excludeRentalId ? { rentalId: { not: options.excludeRentalId } } : {})
    },
    select: { rentalId: true, startAt: true, endAt: true, rental: { select: { bookingCode: true } } }
  });
  for (const leg of history)
    if (!rentals.some((r) => r.id === leg.rentalId))
      rentals.push({
        id: leg.rentalId,
        bookingCode: leg.rental.bookingCode,
        pickupAt: leg.startAt,
        returnAt: leg.endAt!
      });
  const blockBuffer = options.kind === "BLOCK" ? 0 : buffer;
  const blocks = await tx.vehicleAvailabilityBlock.findMany({
    where: {
      vehicleId,
      ...(options.excludeBlockId ? { id: { not: options.excludeBlockId } } : {}),
      startAt: { lt: new Date(endAt.getTime() + blockBuffer) },
      endAt: { gt: new Date(startAt.getTime() - blockBuffer) }
    },
    select: { id: true, startAt: true, endAt: true, reason: true },
    orderBy: [{ startAt: "asc" }, { id: "asc" }]
  });
  return { rentals, blocks };
}
export function driverConflicts(
  tx: Prisma.TransactionClient,
  driverId: string,
  startAt: Date,
  endAt: Date,
  excludeRentalId?: string
) {
  return tx.rentalBooking.findMany({
    where: {
      driverId,
      ...activeRentalLockWhere(),
      ...(excludeRentalId ? { id: { not: excludeRentalId } } : {}),
      pickupAt: { lt: endAt },
      returnAt: { gt: startAt }
    },
    select: { id: true, bookingCode: true, pickupAt: true, returnAt: true },
    orderBy: [{ pickupAt: "asc" }, { id: "asc" }]
  });
}

export type ScheduleEvent = {
  id: string;
  recordId: string;
  kind: "RENTAL" | "BLOCK";
  startAt: Date;
  endAt: Date;
  vehicleId: string | null;
  driverId: string | null;
  bufferMinutes: number;
  locking: boolean;
  label: string;
  status: string;
  vehicleLabel: string;
  driverLabel: string;
  note?: string | null;
};
export function eventConflicts(events: ScheduleEvent[]) {
  const items: { firstId: string; secondId: string; resource: "VEHICLE" | "DRIVER"; resourceId: string }[] =
    [];
  let total = 0;
  for (let i = 0; i < events.length; i++) {
    const a = events[i];
    if (!a.locking) continue;
    for (const b of events.slice(i + 1)) {
      if (!b.locking) continue;
      const add = (resource: "VEHICLE" | "DRIVER", resourceId: string) => {
        total++;
        if (items.length < 200) items.push({ firstId: a.id, secondId: b.id, resource, resourceId });
      };
      if (
        a.vehicleId &&
        a.vehicleId === b.vehicleId &&
        overlaps(
          a.startAt,
          a.endAt,
          b.startAt,
          b.endAt,
          a.kind === "BLOCK" && b.kind === "BLOCK" ? 0 : Math.max(a.bufferMinutes, b.bufferMinutes)
        )
      )
        add("VEHICLE", a.vehicleId);
      if (a.driverId && a.driverId === b.driverId && overlaps(a.startAt, a.endAt, b.startAt, b.endAt))
        add("DRIVER", a.driverId);
    }
  }
  return { items, total, truncated: total > items.length };
}
