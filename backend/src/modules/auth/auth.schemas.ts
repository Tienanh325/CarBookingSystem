import { z } from "zod";

const usernameSchema = z
  .string()
  .trim()
  .min(3, "Ten tai khoan toi thieu 3 ky tu")
  .max(60, "Ten tai khoan toi da 60 ky tu")
  .regex(/^[a-zA-Z0-9._-]+$/, "Ten tai khoan chi gom chu, so, dau cham, gach duoi hoac gach ngang")
  .transform((v) => v.toLowerCase());

export const registerSchema = z.object({
  username: usernameSchema.optional(),
  phone: z.string().min(9).max(15),
  fullName: z.string().min(2).max(120),
  email: z.string().email().optional(),
  password: z.string().min(6).max(100)
});

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(3).max(191).optional(),
    username: z.string().trim().min(3).max(60).optional(),
    phone: z.string().trim().min(3).max(191).optional(),
    password: z.string().min(6).max(100),
    portal: z.enum(["ADMIN", "CUSTOMER", "OWNER", "DRIVER"]).optional()
  })
  .refine((data) => Boolean(data.identifier || data.username || data.phone), {
    message: "Vui long nhap ten tai khoan, so dien thoai hoac email"
  });

export const sendOtpSchema = z.object({
  phone: z.string().min(9).max(15)
});

export const verifyOtpSchema = z.object({
  phone: z.string().min(9).max(15),
  otp: z.string().length(6)
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20)
});

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(5).max(191)
});

export const resetPasswordSchema = z.object({
  token: z.string().min(40).max(200),
  password: z.string().min(8).max(100)
});

export const updateProfileSchema = z.object({
  username: z
    .union([usernameSchema, z.literal(""), z.null()])
    .transform((v) => (v === "" ? null : v))
    .optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z
    .union([z.string().trim().email().max(191), z.literal(""), z.null()])
    .transform((v) => (v === "" ? null : v))
    .optional(),
  phone: z.string().trim().min(9).max(15).optional(),
  avatarUrl: z
    .union([z.string().trim().url().max(1000), z.literal(""), z.null()])
    .transform((v) => (v === "" ? null : v))
    .optional()
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6).max(100),
  newPassword: z.string().min(6).max(100)
});
