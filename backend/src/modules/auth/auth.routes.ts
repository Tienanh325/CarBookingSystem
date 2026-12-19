import { Router } from "express";
import { env } from "../../config/env";
import { validate } from "../../middlewares/validate.middleware";
import { requireAuth } from "../../middlewares/auth.middleware";
import rateLimit from "express-rate-limit";
import * as controller from "./auth.controller";
import {
  changePasswordSchema,
  loginSchema,
  forgotPasswordSchema,
  refreshTokenSchema,
  registerSchema,
  resetPasswordSchema,
  sendOtpSchema,
  updateProfileSchema,
  verifyOtpSchema
} from "./auth.schemas";

export const authRouter = Router();

authRouter.get("/me", requireAuth, controller.getMe);
authRouter.patch("/me", requireAuth, validate({ body: updateProfileSchema }), controller.updateMe);
authRouter.post(
  "/change-password",
  requireAuth,
  validate({ body: changePasswordSchema }),
  controller.changePassword
);

authRouter.use(
  rateLimit({
    windowMs: 60000,
    limit: env.authRateLimit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({
        success: false,
        error: { code: "AUTH_RATE_LIMITED", message: "Quá nhiều yêu cầu xác thực. Vui lòng thử lại sau." }
      })
  })
);

authRouter.post("/register", validate({ body: registerSchema }), controller.register);
authRouter.post("/login", validate({ body: loginSchema }), controller.login);
authRouter.post("/forgot-password", validate({ body: forgotPasswordSchema }), controller.forgotPassword);
authRouter.post("/reset-password", validate({ body: resetPasswordSchema }), controller.resetPassword);
authRouter.post("/send-otp", validate({ body: sendOtpSchema }), controller.sendOtp);
authRouter.post("/verify-otp", validate({ body: verifyOtpSchema }), controller.verifyOtp);
authRouter.post("/refresh-token", validate({ body: refreshTokenSchema }), controller.refreshToken);
authRouter.post("/logout", requireAuth, controller.logout);
