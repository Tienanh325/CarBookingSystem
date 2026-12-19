import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler";
import { created, ok } from "../../utils/response";
import { estimateRentalQuote } from "../pricing/pricing.service";
import * as service from "./rental.service";

export const estimateRental = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await estimateRentalQuote(req.body, req.auth?.userId)));
});

export const createRental = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(created(await service.createRental(req.auth!.userId, req.body), "Tao don thue xe thanh cong"));
});

export const listRentals = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listRentals(req.auth!.userId, req.auth!.roles, req.query.as as never)));
});
export const rentalHistory = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.rentalHistory(req.auth!.userId, req.auth!.roles, req.query as never)));
});

export const getRental = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getRentalById(req.params.id as string, req.auth!.userId, req.auth!.roles)));
});

export const confirmCheckIn = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.customerConfirmCheckIn(req.params.id as string, req.auth!.userId, req.body?.pin),
      "Xac nhan nhan xe thanh cong"
    )
  );
});

export const quoteExtension = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.quoteExtension(
        req.params.id as string,
        req.auth!.userId,
        req.query.newReturnAt as unknown as Date
      )
    )
  );
});

export const requestExtension = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await service.requestExtension(req.params.id as string, req.auth!.userId, req.body),
        "Da gui yeu cau gia han"
      )
    );
});

export const confirmReturn = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.customerConfirmReturn(req.params.id as string, req.auth!.userId),
      "Quyet toan va hoan tat don thue"
    )
  );
});

export const disputeReturn = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.customerDisputeReturn(req.params.id as string, req.auth!.userId, req.body),
      "Da ghi nhan khieu nai phat sinh"
    )
  );
});

export const cancelRental = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.cancelRentalByCustomer(
        req.params.id as string,
        req.auth!.userId,
        req.body.reason,
        req.body.expectedFee
      ),
      "Đã hủy đơn thuê"
    )
  );
});

export const getInvoice = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getRentalInvoice(req.params.id as string, req.auth!.userId, req.auth!.roles)));
});

export const rateRental = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await service.rateRental(req.params.id as string, req.auth!.userId, req.body),
        "Đã ghi nhận đánh giá."
      )
    );
});
