import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import * as controller from "./vehicle.controller";
import { availableVehiclesQuerySchema, vehicleIdParamSchema } from "./vehicle.schemas";

export const vehicleRouter = Router();

vehicleRouter.get("/available", validate({ query: availableVehiclesQuerySchema }), controller.listAvailable);
vehicleRouter.get("/:id", validate({ params: vehicleIdParamSchema }), controller.getDetail);
