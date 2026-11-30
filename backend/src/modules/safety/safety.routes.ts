import { Router } from "express";
import { authorize, requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { ROLES } from "../../utils/roles";
import * as controller from "./safety.controller";
import {
  emergencyContactSchema,
  idSchema,
  rentalMessageSchema,
  safetyListSchema,
  shareRentalSchema,
  sosSchema,
  sosStatusSchema,
  tokenSchema
} from "./safety.schemas";

export const safetyRouter = Router();
safetyRouter.get("/share/:token", validate({ params: tokenSchema }), controller.sharedRental);
safetyRouter.use(requireAuth);
safetyRouter.get("/emergency-contacts", controller.contacts);
safetyRouter.post(
  "/emergency-contacts",
  validate({ body: emergencyContactSchema }),
  controller.createContact
);
safetyRouter.delete("/emergency-contacts/:id", validate({ params: idSchema }), controller.deleteContact);
safetyRouter.post("/sos", validate({ body: sosSchema }), controller.createSos);
safetyRouter.get(
  "/sos",
  authorize(ROLES.ADMIN, ROLES.OPERATOR, ROLES.SUPPORT),
  validate({ query: safetyListSchema }),
  controller.listSos
);
safetyRouter.patch(
  "/sos/:id",
  authorize(ROLES.ADMIN, ROLES.OPERATOR, ROLES.SUPPORT),
  validate({ params: idSchema, body: sosStatusSchema }),
  controller.updateSos
);
safetyRouter.post(
  "/rentals/:id/share",
  validate({ params: idSchema, body: shareRentalSchema }),
  controller.shareRental
);
safetyRouter.get("/rentals/:id/messages", validate({ params: idSchema }), controller.messages);
safetyRouter.post(
  "/rentals/:id/messages",
  validate({ params: idSchema, body: rentalMessageSchema }),
  controller.sendMessage
);
safetyRouter.get("/rentals/:id/contact", validate({ params: idSchema }), controller.contact);
