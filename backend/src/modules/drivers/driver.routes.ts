import { evidenceBody } from "../../integrations/evidence";
import { uploadInspection } from "../rentals/inspection-upload";
import { paginationSchema } from "../../utils/pagination";
import { Router } from "express";
import { authorize, requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { asyncHandler } from "../../utils/async-handler";
import { ok } from "../../utils/response";
import { ROLES } from "../../utils/roles";
import { checkInPayloadSchema, checkOutPayloadSchema } from "../rentals/rental.schemas";
import * as walletController from "../wallets/wallet.controller";
import { createWithdrawalSchema } from "../wallets/wallet.schemas";
import { assetIdSchema, documentUploadUrlSchema } from "./driver-assets.schemas";
import * as assets from "./driver-assets.service";
import * as controller from "./driver.controller";
import {
  availableDriversQuerySchema,
  registerDriverSchema,
  rentalParamSchema,
  updateDriverSchema,
  updateLocationSchema
} from "./driver.schemas";

export const driverRouter = Router();

driverRouter.get("/available", validate({ query: availableDriversQuerySchema }), controller.listAvailable);

driverRouter.use(requireAuth);
driverRouter.post("/register", validate({ body: registerDriverSchema }), controller.register);

driverRouter.use(authorize(ROLES.DRIVER, ROLES.ADMIN));
driverRouter.get("/me", controller.getMe);
driverRouter.patch("/me", validate({ body: updateDriverSchema }), controller.updateMe);
driverRouter.post("/me/online", controller.goOnline);
driverRouter.post("/me/offline", controller.goOffline);
driverRouter.post("/me/location", validate({ body: updateLocationSchema }), controller.updateLocation);
driverRouter.get(
  "/me/documents",
  asyncHandler(async (req, res) => res.json(ok(await assets.listDocuments(req.auth!.userId))))
);
driverRouter.post(
  "/me/documents/upload-url",
  validate({ body: documentUploadUrlSchema }),
  asyncHandler(async (req, res) =>
    res.status(201).json(ok(await assets.createDocumentUpload(req.auth!.userId, req.body)))
  )
);
driverRouter.get(
  "/me/documents/:id/download-url",
  validate({ params: assetIdSchema }),
  asyncHandler(async (req, res) =>
    res.json(ok(await assets.documentDownload(req.auth!.userId, req.params.id as string)))
  )
);

driverRouter.get("/me/assignments", controller.listAssignments);
driverRouter.post(
  "/rentals/:id/accept",
  validate({ params: rentalParamSchema }),
  controller.acceptAssignment
);
driverRouter.post(
  "/rentals/:id/heading",
  validate({ params: rentalParamSchema }),
  controller.headingToHandover
);
driverRouter.post("/rentals/:id/photos/:stage", evidenceBody, uploadInspection("DRIVER"));
driverRouter.post(
  "/rentals/:id/check-in",
  validate({ params: rentalParamSchema, body: checkInPayloadSchema }),
  controller.checkIn
);
driverRouter.post(
  "/rentals/:id/check-out",
  validate({ params: rentalParamSchema, body: checkOutPayloadSchema }),
  controller.checkOut
);
driverRouter.get("/me/earnings", controller.getEarnings);
driverRouter.get(
  "/me/wallet/transactions",
  validate({ query: paginationSchema }),
  walletController.driverHistory
);
driverRouter.get("/me/wallet", walletController.getDriverWallet);
driverRouter.post(
  "/me/withdrawals",
  validate({ body: createWithdrawalSchema }),
  walletController.createWithdrawal
);
