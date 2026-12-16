import { Worker, type Job } from "bullmq";
import { env } from "../config/env";
import { logger, alertOps } from "../config/logger";
import { enqueueOperation, operationsQueue, operationsQueueName } from "../config/queue";
import { prisma } from "../config/prisma";
import { createNotification } from "../modules/notifications/notification.service";

async function expireDocuments() {
  const now = new Date();
  const [expiredDrivers, expiredKyc, expiredVehicles] = await Promise.all([
    prisma.driverDocument.findMany({
      where: { expiresAt: { lt: now }, status: "APPROVED" },
      include: { driver: { select: { userId: true } } }
    }),
    prisma.customerDocument.findMany({
      where: { expiresAt: { lt: now }, status: "APPROVED" },
      select: { id: true, userId: true, type: true }
    }),
    prisma.vehicleDocument.findMany({
      where: { expiresAt: { lt: now }, status: "APPROVED" },
      include: { vehicle: { include: { owner: { select: { userId: true } } } } }
    })
  ]);

  if (expiredDrivers.length) {
    await prisma.driverDocument.updateMany({
      where: { id: { in: expiredDrivers.map((d) => d.id) }, status: "APPROVED" },
      data: { status: "EXPIRED" }
    });
    await Promise.all(
      expiredDrivers.map((doc) =>
        createNotification({
          userId: doc.driver.userId,
          title: "Giấy tờ tài xế đã hết hạn",
          body: `${doc.type} đã hết hạn. Vui lòng cập nhật giấy tờ mới.`,
          push: true
        })
      )
    );
  }

  if (expiredKyc.length) {
    await prisma.customerDocument.updateMany({
      where: { id: { in: expiredKyc.map((d) => d.id) }, status: "APPROVED" },
      data: { status: "EXPIRED" }
    });
    await Promise.all(
      expiredKyc.map((doc) =>
        createNotification({
          userId: doc.userId,
          title: "Hồ sơ KYC đã hết hạn",
          body: `${doc.type} đã hết hạn. Vui lòng cập nhật trước khi thuê tự lái.`,
          push: true
        })
      )
    );
  }

  if (expiredVehicles.length) {
    await prisma.vehicleDocument.updateMany({
      where: { id: { in: expiredVehicles.map((d) => d.id) }, status: "APPROVED" },
      data: { status: "EXPIRED" }
    });
    await Promise.all(
      expiredVehicles
        .filter((doc) => doc.vehicle.owner?.userId)
        .map((doc) =>
          createNotification({
            userId: doc.vehicle.owner!.userId,
            title: "Giấy tờ xe đã hết hạn",
            body: `Xe ${doc.vehicle.plateNumber}: ${doc.type} đã hết hạn.`,
            push: true
          })
        )
    );
  }

  return {
    expiredDrivers: expiredDrivers.length,
    expiredKyc: expiredKyc.length,
    expiredVehicles: expiredVehicles.length
  };
}

async function processOperation(job: Job) {
  switch (job.name) {
    case "health.check":
      return { challenge: job.data.challenge };
    case "documents.expire":
      return expireDocuments();
    default:
      throw new Error(`Unsupported operations job: ${job.name}`);
  }
}

export async function startOperationsWorker() {
  if (!env.redisUrl || !operationsQueue) return async () => undefined;
  const queue = operationsQueue;

  const worker = new Worker(operationsQueueName, processOperation, {
    connection: { url: env.redisUrl },
    concurrency: 2
  });
  worker.on("completed", (job, result) =>
    logger.info({ jobId: job.id, job: job.name, result }, "Operations job completed")
  );
  worker.on("failed", (job, error) => {
    void alertOps("Operations job failed", {
      jobId: job?.id,
      job: job?.name,
      attempt: job?.attemptsMade,
      error: error.message
    });
  });

  const scheduleExpiryScan = () =>
    enqueueOperation("documents.expire", {}, `documents-expire-${Math.floor(Date.now() / 3_600_000)}`);
  await scheduleExpiryScan();
  const timer = setInterval(() => void scheduleExpiryScan(), 60 * 60_000);
  timer.unref();

  return async () => {
    clearInterval(timer);
    await worker.close();
    await queue.close();
  };
}
