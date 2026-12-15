import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    user: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn(),
    authSession: { deleteMany: vi.fn(), create: vi.fn() }
  }
}));

vi.mock("../src/config/prisma", () => ({ prisma: prismaMock }));

import { loginSchema, registerSchema } from "../src/modules/auth/auth.schemas";
import { login } from "../src/modules/auth/auth.service";

describe("username & portal authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (callback) => callback(prismaMock));
    prismaMock.user.updateMany.mockResolvedValue({ count: 1 });
  });

  it("accepts username/identifier/phone and portal in loginSchema", () => {
    expect(loginSchema.parse({ identifier: "admin", password: "Password123", portal: "ADMIN" })).toEqual({
      identifier: "admin",
      password: "Password123",
      portal: "ADMIN"
    });
    expect(loginSchema.parse({ phone: "0911111111", password: "Password123" })).toEqual({
      phone: "0911111111",
      password: "Password123"
    });
    expect(
      registerSchema.parse({
        username: "Khach_01",
        phone: "0912345678",
        fullName: "Nguyen Van A",
        password: "Password123"
      }).username
    ).toBe("khach_01");
  });

  it("logs in Admin by username when portal is ADMIN and rejects non-admin", async () => {
    const passwordHash = await bcrypt.hash("Admin@123456", 4);
    prismaMock.user.findFirst.mockResolvedValue({
      id: "user-admin",
      username: "admin",
      phone: "0900000000",
      email: "admin@gorent.local",
      fullName: "Admin",
      avatarUrl: null,
      status: "ACTIVE",
      passwordHash,
      createdAt: new Date(),
      lastLoginAt: null,
      roles: [{ role: { name: "ADMIN", permissions: [{ permission: { key: "dashboard.view" } }] } }]
    });
    prismaMock.user.findUnique.mockResolvedValue({
      id: "user-admin",
      username: "admin",
      phone: "0900000000",
      email: "admin@gorent.local",
      fullName: "Admin",
      avatarUrl: null,
      status: "ACTIVE",
      createdAt: new Date(),
      lastLoginAt: new Date(),
      roles: [{ role: { name: "ADMIN", permissions: [{ permission: { key: "dashboard.view" } }] } }]
    });

    const result = await login({ identifier: "ADMIN", password: "Admin@123456", portal: "ADMIN" });
    expect(result.user.username).toBe("admin");
    expect(result.tokens.accessToken).toBeTruthy();
    // A password change between bcrypt comparison and session creation must stop the old login.
    prismaMock.user.updateMany.mockResolvedValueOnce({ count: 0 });
    prismaMock.authSession.create.mockClear();
    await expect(
      login({ identifier: "ADMIN", password: "Admin@123456", portal: "ADMIN" })
    ).rejects.toMatchObject({ code: "AUTH_INVALID_CREDENTIALS" });
    expect(prismaMock.authSession.create).not.toHaveBeenCalled();

    prismaMock.user.findFirst.mockResolvedValue({
      id: "user-cust",
      username: "khachhang",
      phone: "0911111111",
      email: "khach@gorent.local",
      fullName: "Khach",
      avatarUrl: null,
      status: "ACTIVE",
      passwordHash,
      createdAt: new Date(),
      lastLoginAt: null,
      roles: [{ role: { name: "CUSTOMER", permissions: [] } }]
    });

    await expect(
      login({ identifier: "khachhang", password: "Admin@123456", portal: "ADMIN" })
    ).rejects.toMatchObject({ statusCode: 403, code: "AUTH_PORTAL_FORBIDDEN" });
  });
});
