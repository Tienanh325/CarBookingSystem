import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler";
import { created, ok } from "../../utils/response";
import * as rentalService from "../rentals/rental.service";
import * as service from "./owner.service";

export const register = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(created(await service.registerOwner(req.auth!.userId, req.body), "Dang ky chu xe thanh cong"));
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getMe(req.auth!.userId)));
});

export const updateMe = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.updateMe(req.auth!.userId, req.body), "Cap nhat ho so chu xe thanh cong"));
});

export const listVehicles = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listMyVehicles(req.auth!.userId)));
});

export const createVehicle = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(created(await service.createMyVehicle(req.auth!.userId, req.body), "Gui xe cho duyet thanh cong"));
});

export const updateVehicle = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.updateMyVehicle(req.auth!.userId, req.params.id as string, req.body),
      "Cap nhat xe thanh cong"
    )
  );
});

export const deleteVehicle = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.deleteMyVehicle(req.auth!.userId, req.params.id as string), "Xoa xe thanh cong"));
});

export const addImage = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await service.addVehicleImage(req.auth!.userId, req.params.id as string, req.body),
        "Them anh xe thanh cong"
      )
    );
});

export const addDocument = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await service.addVehicleDocument(req.auth!.userId, req.params.id as string, req.body),
        "Them giay to xe thanh cong"
      )
    );
});

export const listBlocks = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listBlocks(req.auth!.userId, req.params.id as string)));
});

export const createBlock = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await service.createBlock(req.auth!.userId, req.params.id as string, req.body),
        "Khoa lich xe thanh cong"
      )
    );
});

export const deleteBlock = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.deleteBlock(req.auth!.userId, req.params.id as string, req.params.blockId as string),
      "Mo khoa lich xe thanh cong"
    )
  );
});

export const confirmRental = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.confirmRental(req.auth!.userId, req.params.id as string, req.body),
      "Cap nhat xac nhan don thanh cong"
    )
  );
});

export const reviewExtension = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.reviewExtension(req.auth!.userId, req.params.id as string, req.body),
      "Xu ly yeu cau gia han thanh cong"
    )
  );
});

export const checkIn = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await rentalService.submitCheckIn(req.params.id as string, req.auth!.userId, "OWNER", req.body),
      "Lap bien ban Check-in thanh cong"
    )
  );
});

export const checkOut = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await rentalService.submitCheckOut(req.params.id as string, req.auth!.userId, "OWNER", req.body),
      "Lap bien ban Check-out thanh cong"
    )
  );
});
