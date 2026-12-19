import * as fines from "../fines/fine.controller";
import { fileParams, fineParams, noticeSchema, responseSchema } from "../fines/fine-policy";
import * as dispute from "./dispute.controller";
import { evidenceBody } from "../../integrations/evidence";
import { viewInspection } from "./inspection-upload";
import { Router } from "express";
import { authorize, requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { ROLES } from "../../utils/roles";
import * as controller from "./rental.controller";
import * as documents from "./rental-documents.controller";
import * as operations from "./rental-operations.controller";
import {
  cancelRentalSchema,
  confirmCheckInSchema,
  createRentalSchema,
  disputeRentalSchema,
  estimateRentalSchema,
  listRentalsQuerySchema,
  rentalHistoryQuerySchema,
  rateRentalSchema,
  rentalIdParamSchema,
  requestExtensionSchema
} from "./rental.schemas";

export const rentalRouter = Router();

rentalRouter.post("/estimate", validate({ body: estimateRentalSchema }), controller.estimateRental);

rentalRouter.use(requireAuth);
rentalRouter.get("/fines", fines.list(false));
rentalRouter.get("/:id/fines", validate({ params: rentalIdParamSchema }), fines.inspect);
rentalRouter.post("/:id/fines/files/:kind", validate({ params: fileParams }), evidenceBody, fines.upload);
rentalRouter.post("/:id/fines", validate({ params: rentalIdParamSchema, body: noticeSchema }), fines.create);
rentalRouter.post(
  "/:id/fines/:fineId/respond",
  validate({ params: fineParams, body: responseSchema }),
  fines.act
);
rentalRouter.get("/:id/dispute", validate({ params: rentalIdParamSchema }), dispute.access, dispute.history);
rentalRouter.post(
  "/:id/dispute/files",
  validate({ params: rentalIdParamSchema }),
  evidenceBody,
  dispute.upload
);
rentalRouter.post(
  "/:id/dispute/evidence",
  validate({ params: rentalIdParamSchema, body: dispute.statement }),
  dispute.submit
);
rentalRouter.get("/:id/photos/:photoId", viewInspection);
rentalRouter.post(
  "/",
  authorize(ROLES.CUSTOMER),
  validate({ body: createRentalSchema }),
  controller.createRental
);
rentalRouter.get("/", validate({ query: listRentalsQuerySchema }), controller.listRentals);
rentalRouter.get("/history", validate({ query: rentalHistoryQuerySchema }), controller.rentalHistory);
rentalRouter.get("/:id", validate({ params: rentalIdParamSchema }), controller.getRental);
rentalRouter.get("/:id/operations", validate({ params: rentalIdParamSchema }), operations.list);
rentalRouter.post(
  "/:id/operations/:operationId/respond",
  authorize(ROLES.CUSTOMER),
  validate({ params: operations.operationParams, body: operations.responseSchema }),
  operations.respond
);
rentalRouter.get("/:id/documents", validate({ params: rentalIdParamSchema }), documents.documents);
rentalRouter.get(
  "/:id/documents/export",
  validate({ params: rentalIdParamSchema, query: documents.exportSchema }),
  documents.exportDocuments
);
rentalRouter.post("/:id/contract", validate({ params: rentalIdParamSchema }), documents.issue);
rentalRouter.post(
  "/:id/contract/acknowledge",
  validate({ params: rentalIdParamSchema, body: documents.acknowledgeSchema }),
  documents.acknowledge
);
rentalRouter.get(
  "/:id/extension-quote",
  authorize(ROLES.CUSTOMER),
  validate({ params: rentalIdParamSchema, query: requestExtensionSchema }),
  controller.quoteExtension
);
rentalRouter.post(
  "/:id/confirm-checkin",
  authorize(ROLES.CUSTOMER),
  validate({ params: rentalIdParamSchema, body: confirmCheckInSchema }),
  controller.confirmCheckIn
);
rentalRouter.post(
  "/:id/extensions",
  authorize(ROLES.CUSTOMER),
  validate({ params: rentalIdParamSchema, body: requestExtensionSchema }),
  controller.requestExtension
);
rentalRouter.post(
  "/:id/confirm-return",
  authorize(ROLES.CUSTOMER),
  validate({ params: rentalIdParamSchema }),
  controller.confirmReturn
);
rentalRouter.post(
  "/:id/dispute",
  authorize(ROLES.CUSTOMER),
  validate({ params: rentalIdParamSchema, body: disputeRentalSchema }),
  controller.disputeReturn
);
rentalRouter.post(
  "/:id/cancel",
  authorize(ROLES.CUSTOMER),
  validate({ params: rentalIdParamSchema, body: cancelRentalSchema }),
  controller.cancelRental
);
rentalRouter.get("/:id/invoice", validate({ params: rentalIdParamSchema }), controller.getInvoice);
rentalRouter.post(
  "/:id/rating",
  authorize(ROLES.CUSTOMER),
  validate({ params: rentalIdParamSchema, body: rateRentalSchema }),
  controller.rateRental
);
