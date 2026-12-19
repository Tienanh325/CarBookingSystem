import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler";
import { created, ok } from "../../utils/response";
import * as service from "./wallet.service";

export const customerHistory = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.walletHistory(req.auth!.userId, "CUSTOMER", req.query as never)));
});
export const ownerHistory = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.walletHistory(req.auth!.userId, "OWNER", req.query as never)));
});
export const driverHistory = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.walletHistory(req.auth!.userId, "DRIVER", req.query as never)));
});

export const getCustomerWallet = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getCustomerWallet(req.auth!.userId)));
});

export const createTopUp = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(await service.createTopUp(req.auth!.userId, req.body.amount), "Tao ma nap tien thanh cong")
    );
});

export const getOwnerWallet = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getOwnerWallet(req.auth!.userId)));
});

export const createOwnerWithdrawal = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await service.createWithdrawalForPayee(req.auth!.userId, "OWNER", req.body),
        "Tao yeu cau rut tien chu xe thanh cong"
      )
    );
});

export const getDriverWallet = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getDriverWallet(req.auth!.userId)));
});

export const createWithdrawal = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await service.createWithdrawalForPayee(req.auth!.userId, "DRIVER", req.body),
        "Tao yeu cau rut tien tai xe thanh cong"
      )
    );
});

export const listWithdrawals = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listWithdrawals(req.query as never)));
});

export const approveWithdrawal = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.reviewWithdrawal(req.params.id as string, req.auth!.userId, true),
      "Duyet rut tien thanh cong"
    )
  );
});

export const rejectWithdrawal = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.reviewWithdrawal(req.params.id as string, req.auth!.userId, false, req.body.reason),
      "Tu choi rut tien thanh cong"
    )
  );
});

export const listRefunds = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listRefunds(req.query as never)));
});

export const approveRefund = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.reviewRefund(req.params.id as string, req.auth!.userId, true),
      "Đã duyệt và hoàn tiền vào ví."
    )
  );
});

export const rejectRefund = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.reviewRefund(req.params.id as string, req.auth!.userId, false, req.body.reason),
      "Đã từ chối yêu cầu hoàn tiền."
    )
  );
});
