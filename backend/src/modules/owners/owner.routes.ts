import { asyncHandler } from "../../utils/async-handler";
import { ok } from "../../utils/response";
import { uploadVehicleFile } from "./owner.service";
import { evidenceBody } from "../../integrations/evidence";
import { uploadInspection } from "../rentals/inspection-upload";
import { paginationSchema } from "../../utils/pagination";
import { Router } from "express";
import { authorize, requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { ROLES } from "../../utils/roles";
import { checkInPayloadSchema, checkOutPayloadSchema } from "../rentals/rental.schemas";
import * as walletController from "../wallets/wallet.controller";
import { createWithdrawalSchema } from "../wallets/wallet.schemas";
import * as controller from "./owner.controller";
import {
  addVehicleDocumentSchema,
  addVehicleImageSchema,
  blockParamSchema,
  confirmRentalSchema,
  createBlockSchema,
  createVehicleSchema,
  idParamSchema,
  registerOwnerSchema,
  reviewExtensionSchema,
  updateOwnerSchema,
  updateVehicleSchema
} from "./owner.schemas";

export const ownerRouter = Router();

ownerRouter.use(requireAuth);
ownerRouter.post("/register", validate({ body: registerOwnerSchema }), controller.register);

ownerRouter.use(authorize(ROLES.OWNER, ROLES.ADMIN));
ownerRouter.post(
  "/me/vehicles/:id/files/:kind",
  evidenceBody,
  asyncHandler(async (req, res) =>
    res.json(
      ok(
        await uploadVehicleFile(
          req.auth!.userId,
          String(req.params.id),
          String(req.params.kind),
          req.body,
          req.header("content-type") ?? ""
        )
      )
    )
  )
);
ownerRouter.get("/me", controller.getMe);
ownerRouter.patch("/me", validate({ body: updateOwnerSchema }), controller.updateMe);
ownerRouter.get("/me/vehicles", controller.listVehicles);
ownerRouter.post("/me/vehicles", validate({ body: createVehicleSchema }), controller.createVehicle);
ownerRouter.patch(
  "/me/vehicles/:id",
  validate({ params: idParamSchema, body: updateVehicleSchema }),
  controller.updateVehicle
);
ownerRouter.delete("/me/vehicles/:id", validate({ params: idParamSchema }), controller.deleteVehicle);
ownerRouter.post(
  "/me/vehicles/:id/images",
  validate({ params: idParamSchema, body: addVehicleImageSchema }),
  controller.addImage
);
ownerRouter.post(
  "/me/vehicles/:id/documents",
  validate({ params: idParamSchema, body: addVehicleDocumentSchema }),
  controller.addDocument
);
ownerRouter.get("/me/vehicles/:id/blocks", validate({ params: idParamSchema }), controller.listBlocks);
ownerRouter.post(
  "/me/vehicles/:id/blocks",
  validate({ params: idParamSchema, body: createBlockSchema }),
  controller.createBlock
);
ownerRouter.delete(
  "/me/vehicles/:id/blocks/:blockId",
  validate({ params: blockParamSchema }),
  controller.deleteBlock
);

ownerRouter.post(
  "/rentals/:id/confirm",
  validate({ params: idParamSchema, body: confirmRentalSchema }),
  controller.confirmRental
);
ownerRouter.post(
  "/extensions/:id/review",
  validate({ params: idParamSchema, body: reviewExtensionSchema }),
  controller.reviewExtension
);
ownerRouter.post("/rentals/:id/photos/:stage", evidenceBody, uploadInspection("OWNER"));
ownerRouter.post(
  "/rentals/:id/check-in",
  validate({ params: idParamSchema, body: checkInPayloadSchema }),
  controller.checkIn
);
ownerRouter.post(
  "/rentals/:id/check-out",
  validate({ params: idParamSchema, body: checkOutPayloadSchema }),
  controller.checkOut
);

ownerRouter.get(
  "/me/wallet/transactions",
  validate({ query: paginationSchema }),
  walletController.ownerHistory
);
ownerRouter.get("/me/wallet", walletController.getOwnerWallet);
ownerRouter.post(
  "/me/withdrawals",
  validate({ body: createWithdrawalSchema }),
  walletController.createOwnerWithdrawal
);
