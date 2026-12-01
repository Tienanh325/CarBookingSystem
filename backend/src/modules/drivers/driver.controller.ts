import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler";
import { created, ok } from "../../utils/response";
import * as rentalService from "../rentals/rental.service";
import * as service from "./driver.service";

export const listAvailable = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listAvailableDrivers(req.query as never)));
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getMe(req.auth!.userId)));
});

export const register = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(created(await service.registerDriver(req.auth!.userId, req.body), "Dang ky tai xe thanh cong"));
});

export const updateMe = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.updateMe(req.auth!.userId, req.body), "Cap nhat ho so thanh cong"));
});

export const goOnline = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.setOnline(req.auth!.userId, true), "Da bat trang thai Online"));
});

export const goOffline = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.setOnline(req.auth!.userId, false), "Da tat trang thai Online"));
});

export const updateLocation = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.updateLocation(req.auth!.userId, req.body)));
});

export const listAssignments = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listAssignments(req.auth!.userId)));
});

export const acceptAssignment = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(await service.acceptAssignment(req.auth!.userId, req.params.id as string), "Da nhan lich nhiem vu")
  );
});

export const headingToHandover = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.markHeadingToHandover(req.auth!.userId, req.params.id as string),
      "Da cap nhat dang di chuyen"
    )
  );
});

export const checkIn = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await rentalService.submitCheckIn(req.params.id as string, req.auth!.userId, "DRIVER", req.body),
      "Tai xe da lap bien ban Check-in"
    )
  );
});

export const checkOut = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await rentalService.submitCheckOut(req.params.id as string, req.auth!.userId, "DRIVER", req.body),
      "Tai xe da lap bien ban Check-out"
    )
  );
});

export const getEarnings = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getEarnings(req.auth!.userId)));
});
