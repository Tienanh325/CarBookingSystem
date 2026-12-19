import { startPdfWorker } from "./modules/rentals/rental-pdf.service";
import http from "http";
import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { prisma } from "./config/prisma";
import { startReconciliationWorker } from "./modules/payments/reconciliation.service";
import { registerSocketServer } from "./realtime/socket";
import { startOperationsWorker } from "./workers/operations.worker";
import { startRentalSchedulerWorker } from "./workers/rental-scheduler.worker";

async function bootstrap() {
  await prisma.$connect();
  const app = createApp();
  const server = http.createServer(app);

  const io = await registerSocketServer(server);
  const stopPdfWorker = startPdfWorker();
  const stopSchedulerWorker = startRentalSchedulerWorker();
  const stopReconciliationWorker = startReconciliationWorker();
  const stopOperationsWorker = await startOperationsWorker();

  server.listen(env.port, () => {
    logger.info({ port: env.port }, `${env.appName} started`);
  });

  const shutdown = async () => {
    stopSchedulerWorker();
    stopReconciliationWorker();
    // Socket.IO closes upgraded connections as well as the HTTP listener.
    await io.close();
    await stopPdfWorker();
    await stopOperationsWorker();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((error) => {
  logger.fatal({ error }, "Application bootstrap failed");
  process.exit(1);
});
