import { prisma } from "../../config/prisma";
import { signedDownloadUrl } from "../../integrations/object-storage.service";
import { asyncHandler } from "../../utils/async-handler";
import { ApiError } from "../../utils/api-error";
import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import * as controller from "./vehicle.controller";
import { availableVehiclesQuerySchema, vehicleIdParamSchema } from "./vehicle.schemas";

export const vehicleRouter = Router();

vehicleRouter.get("/available", validate({ query: availableVehiclesQuerySchema }), controller.listAvailable);
vehicleRouter.get("/:id", validate({ params: vehicleIdParamSchema }), controller.getDetail);
vehicleRouter.get(
  "/images/:photoId",
  asyncHandler(async (req, res) => {
    const image = await prisma.vehicleImage.findUnique({ where: { id: String(req.params.photoId) } });
    if (!image?.objectKey || !image.objectKey.includes("/IMAGE/"))
      throw new ApiError(404, "IMAGE_NOT_FOUND", "Không tìm thấy ảnh xe.");
    res.redirect(await signedDownloadUrl(image.objectKey));
  })
);
