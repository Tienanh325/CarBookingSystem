import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler";
import { ok } from "../../utils/response";
import * as service from "./schedule.service";
import { saveVehicleBlock } from "./vehicle-blocks.service";

export const calendar = asyncHandler(async (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.json(ok(await service.operationsSchedule(req.query as never)));
});
export const resources = asyncHandler(async (req: Request, res: Response) =>
  res.json(ok(await service.scheduleResources(req.query as never)))
);
export const check = asyncHandler(async (req: Request, res: Response) =>
  res.json(ok(await service.checkSchedule(req.body)))
);
export const createBlock = asyncHandler(async (req: Request, res: Response) =>
  res.status(201).json(ok(await saveVehicleBlock(req.auth!.userId, req.body.vehicleId, req.body)))
);
export const updateBlock = asyncHandler(async (req: Request, res: Response) =>
  res.json(ok(await service.updateMaintenance(req.auth!.userId, req.params.id as string, req.body)))
);
export const deleteBlock = asyncHandler(async (req: Request, res: Response) =>
  res.json(ok(await service.deleteMaintenance(req.auth!.userId, req.params.id as string)))
);
