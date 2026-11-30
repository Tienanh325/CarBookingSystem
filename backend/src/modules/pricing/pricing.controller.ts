import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler";
import { created, ok } from "../../utils/response";
import * as service from "./pricing.service";

export const listTaxRules = asyncHandler(async (_req: Request, res: Response) => {
  res.json(ok(await service.listTaxRules()));
});

export const createTaxRule = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json(created(await service.createTaxRule(req.body), "Tao cau hinh thue thanh cong"));
});

export const updateTaxRule = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(await service.updateTaxRule(req.params.id as string, req.body), "Cap nhat cau hinh thue thanh cong")
  );
});
