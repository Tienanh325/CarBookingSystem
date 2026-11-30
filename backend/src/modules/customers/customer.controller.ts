import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler";
import { created, ok } from "../../utils/response";
import * as service from "./customer.service";
import * as kycService from "../kyc/kyc.service";

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getMe(req.auth!.userId)));
});

export const updateMe = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.updateMe(req.auth!.userId, req.body), "Cap nhat ho so thanh cong"));
});

export const listAddresses = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listAddresses(req.auth!.userId)));
});

export const createAddress = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(created(await service.createAddress(req.auth!.userId, req.body), "Them dia chi thanh cong"));
});

export const deleteAddress = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(await service.deleteAddress(req.auth!.userId, req.params.id as string), "Xoa dia chi thanh cong")
  );
});

export const listDocuments = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await kycService.listCustomerDocuments(req.auth!.userId)));
});

export const submitDocument = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(await kycService.submitCustomerDocument(req.auth!.userId, req.body), "Gui ho so KYC thanh cong")
    );
});

export const createDocumentUploadUrl = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await kycService.createCustomerDocumentUpload(req.auth!.userId, req.body),
        "Tao upload KYC thanh cong"
      )
    );
});
