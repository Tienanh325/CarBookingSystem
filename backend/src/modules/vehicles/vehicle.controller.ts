import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler";
import { ok } from "../../utils/response";
import * as service from "./vehicle.service";

export const listVehicleTypes = asyncHandler(async (_req: Request, res: Response) => {
  res.json(ok(await service.listVehicleTypes()));
});

export const listAvailable = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listAvailableVehicles(req.query as never)));
});

export const getDetail = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getVehicleDetails(req.params.id as string)));
});
