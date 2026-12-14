import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler";
import { created, ok } from "../../utils/response";
import * as authService from "./auth.service";
import { revokeSockets } from "../../realtime/socket";

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.registerCustomer(req.body);
  res.status(201).json(created(result, "Dang ky thanh cong"));
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.login(req.body);
  res.json(ok(result, "Dang nhap thanh cong"));
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.requestPasswordReset(req.body.identifier);
  res.json(ok(result, "Neu tai khoan ton tai, huong dan dat lai mat khau da duoc gui"));
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.resetPassword(req.body.token, req.body.password);
  result.sessionIds.forEach(revokeSockets);
  res.json(ok({ passwordReset: true }, "Dat lai mat khau thanh cong"));
});

export const sendOtp = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.sendOtp(req.body.phone);
  res.json(ok(result, "Da gui OTP"));
});

export const verifyOtp = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.verifyOtp(req.body.phone, req.body.otp);
  res.json(ok(result, "Xac thuc OTP thanh cong"));
});

export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.refreshToken(req.body.refreshToken);
  res.json(ok(result, "Lam moi token thanh cong"));
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  await authService.logout(req.auth!.sessionId);
  revokeSockets(req.auth!.sessionId);
  res.json(ok({ loggedOut: true }, "Dang xuat thanh cong"));
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const profile = await authService.getProfile(req.auth!.userId);
  res.json(ok(profile));
});

export const updateMe = asyncHandler(async (req: Request, res: Response) => {
  const profile = await authService.updateProfile(req.auth!.userId, req.body);
  res.json(ok(profile, "Da cap nhat thong tin ca nhan"));
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.changePassword(req.auth!.userId, req.body);
  result.sessionIds.forEach(revokeSockets);
  res.json(ok({ changed: true }, "Doi mat khau thanh cong. Vui long dang nhap lai"));
});
