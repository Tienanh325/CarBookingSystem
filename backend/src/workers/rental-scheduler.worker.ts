import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { withDistributedLock } from "../config/redis";
import { notifyRental } from "../realtime/socket";
import { processOperationDeadlines } from "../modules/rentals/rental-operations.service";

let running = false;

export async function processRentalScheduleTick(now = new Date()) {
  const expiredRentals = await prisma.rentalBooking.findMany({
    where: {
      status: "PENDING_PAYMENT",
      paymentExpiresAt: { lt: now }
    },
    select: { id: true }
  });

  for (const rental of expiredRentals) {
    const changed = await prisma.$transaction(async (tx) => {
      const res = await tx.rentalBooking.updateMany({
        where: { id: rental.id, status: "PENDING_PAYMENT", paymentExpiresAt: { lt: now } },
        data: { status: "EXPIRED", cancelledAt: now, cancelReason: "Het han thanh toan coc" }
      });
      if (!res.count) return false;
      await tx.payment.updateMany({
        where: { rentalId: rental.id, status: "PENDING" },
        data: { status: "FAILED" }
      });
      await tx.promotionUsage.deleteMany({ where: { rentalId: rental.id } });
      await tx.rentalStatusLog.create({
        data: {
          rentalId: rental.id,
          fromStatus: "PENDING_PAYMENT",
          toStatus: "EXPIRED",
          note: "Tu dong het han do qua thoi gian thanh toan"
        }
      });
      return true;
    });
    if (changed) await notifyRental(rental.id, "rental.status.changed");
  }

  const overdueCutoff = new Date(now.getTime() - env.lateReturnGraceMinutes * 60_000);
  const overdueRentals = await prisma.rentalBooking.findMany({
    where: {
      status: "IN_RENTAL",
      returnAt: { lt: overdueCutoff }
    },
    select: { id: true }
  });

  for (const rental of overdueRentals) {
    const changed = await prisma.$transaction(async (tx) => {
      const res = await tx.rentalBooking.updateMany({
        where: { id: rental.id, status: "IN_RENTAL", returnAt: { lt: overdueCutoff } },
        data: { status: "OVERDUE" }
      });
      if (!res.count) return false;
      await tx.rentalStatusLog.create({
        data: {
          rentalId: rental.id,
          fromStatus: "IN_RENTAL",
          toStatus: "OVERDUE",
          note: "Qua thoi gian tra xe du kien"
        }
      });
      return true;
    });
    if (changed) await notifyRental(rental.id, "rental.status.changed");
  }

  const operations = await processOperationDeadlines(now);
  return { expired: expiredRentals.length, overdue: overdueRentals.length, operations };
}

async function tick() {
  if (running) return;
  running = true;
  try {
    await processRentalScheduleTick();
  } catch (error) {
    console.error("Rental scheduler worker failed", error);
  } finally {
    running = false;
  }
}

export function startRentalSchedulerWorker() {
  const execute = () => withDistributedLock("rental-scheduler-worker", 55_000, tick);
  void execute();
  const timer = setInterval(() => void execute(), 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
