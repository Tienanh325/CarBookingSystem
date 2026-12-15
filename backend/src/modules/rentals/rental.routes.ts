import { Router } from "express";
import { authorize, requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { ROLES } from "../../utils/roles";
import * as controller from "./rental.controller";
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
rentalRouter.post(
  "/",
  authorize(ROLES.CUSTOMER),
  validate({ body: createRentalSchema }),
  controller.createRental
);
rentalRouter.get("/", validate({ query: listRentalsQuerySchema }), controller.listRentals);
rentalRouter.get("/history", validate({ query: rentalHistoryQuerySchema }), controller.rentalHistory);
rentalRouter.get("/:id", validate({ params: rentalIdParamSchema }), controller.getRental);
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
