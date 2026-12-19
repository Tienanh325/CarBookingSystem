import { decideCharges, type Decision } from "./dispute-policy";
import { lockRentalForChange } from "../rentals/rental-lock";
import { DriverOnlineStatus, PaymentStatus, Prisma, RentalStatus, VerificationStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../../config/prisma";
import { emitAdmin, notifyRental } from "../../realtime/socket";
import { ApiError } from "../../utils/api-error";
import {
  assertDriverAvailableTx,
  finalizeRentalSettlementTx,
  rentalInclude
} from "../rentals/rental.service";
import { settleCancelledRentalPayment } from "../wallets/wallet.service";
import { computePlatformProfitSummary } from "./financial-metrics";

type ListQuery = {
  search?: string;
  status?: string;
  ownershipType?: "PLATFORM" | "PARTNER";
  rentalMode?: "SELF_DRIVE" | "WITH_DRIVER" | "DRIVER_ONLY";
  page: number;
  limit: number;
};

function pagination(query: { page: number; limit: number }) {
  return {
    skip: (query.page - 1) * query.limit,
    take: query.limit
  };
}

async function resolveOrCreatePartnerUserTx(
  tx: Prisma.TransactionClient,
  params: {
    phone: string;
    email?: string | null;
    fullName: string;
    passwordHash: string;
    roleName: "OWNER" | "DRIVER";
    roleLabel: string;
  }
) {
  const phone = params.phone.trim();
  const email = params.email?.trim().toLowerCase() || null;
  const fullName = params.fullName.trim();

  const existing = await tx.user.findUnique({
    where: { phone },
    include: { ownerProfile: true, driverProfile: true }
  });
  if (email) {
    const emailConflict = await tx.user.findUnique({ where: { email }, select: { id: true } });
    if (emailConflict && emailConflict.id !== existing?.id) {
      throw new ApiError(409, "EMAIL_ALREADY_EXISTS", "Địa chỉ thư điện tử này đã được sử dụng.");
    }
  }

  const targetRole = await tx.role.upsert({
    where: { name: params.roleName },
    create: { name: params.roleName, label: params.roleLabel },
    update: {}
  });

  if (existing) {
    await tx.userRole.upsert({
      where: { userId_roleId: { userId: existing.id, roleId: targetRole.id } },
      update: {},
      create: { userId: existing.id, roleId: targetRole.id }
    });
    if (email && !existing.email) {
      await tx.user.update({ where: { id: existing.id }, data: { email } });
    }
    return existing;
  }

  const customerRole = await tx.role.upsert({
    where: { name: "CUSTOMER" },
    create: { name: "CUSTOMER", label: "Khach thue xe" },
    update: {}
  });

  return tx.user.create({
    data: {
      phone,
      email,
      fullName,
      passwordHash: params.passwordHash,
      roles: {
        create: [{ roleId: customerRole.id }, { roleId: targetRole.id }]
      },
      customerProfile: { create: {} }
    },
    include: { ownerProfile: true, driverProfile: true }
  });
}

export async function dashboard() {
  const [
    totalUsers,
    totalOwners,
    totalDrivers,
    totalVehicles,
    platformVehicles,
    partnerVehicles,
    activeRentals,
    completedRentals,
    cancelledRentals,
    disputedRentals,
    pendingKycCount,
    rentalAgg,
    refundAgg,
    withholdingAgg,
    expenseAgg,
    walletHoldAgg
  ] = await Promise.all([
    prisma.user.count(),
    prisma.ownerProfile.count(),
    prisma.driverProfile.count(),
    prisma.vehicle.count(),
    prisma.vehicle.count({ where: { ownershipType: "PLATFORM" } }),
    prisma.vehicle.count({ where: { ownershipType: "PARTNER" } }),
    prisma.rentalBooking.count({
      where: {
        status: {
          in: [
            RentalStatus.CONFIRMED,
            RentalStatus.DRIVER_ASSIGNED,
            RentalStatus.READY_FOR_HANDOVER,
            RentalStatus.IN_RENTAL,
            RentalStatus.OVERDUE,
            RentalStatus.RETURN_INSPECTION
          ]
        }
      }
    }),
    prisma.rentalBooking.count({ where: { status: RentalStatus.COMPLETED } }),
    prisma.rentalBooking.count({
      where: {
        status: {
          in: [
            RentalStatus.CANCELLED_BY_CUSTOMER,
            RentalStatus.CANCELLED_BY_OWNER,
            RentalStatus.CANCELLED_BY_SYSTEM,
            RentalStatus.EXPIRED
          ]
        }
      }
    }),
    prisma.rentalBooking.count({ where: { status: RentalStatus.DISPUTED } }),
    prisma.customerDocument.count({ where: { status: "PENDING" } }),
    prisma.rentalBooking.aggregate({
      where: { status: RentalStatus.COMPLETED },
      _sum: {
        finalTotal: true,
        platformGrossRevenue: true,
        platformNetRevenue: true,
        promoPlatformCost: true
      }
    }),
    prisma.customerWalletTransaction.aggregate({
      where: { type: "REFUND", status: "COMPLETED" },
      _sum: { amount: true }
    }),
    prisma.taxWithholding.aggregate({ _sum: { taxAmount: true } }),
    prisma.operatingExpense.aggregate({
      where: { category: { not: "PROMO_SUBSIDY" } },
      _sum: { amount: true }
    }),
    prisma.customerWallet.aggregate({ _sum: { heldBalance: true } })
  ]);

  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - 6);
  const [recentRentals, recentExpenses, recentRefunds] = await Promise.all([
    prisma.rentalBooking.findMany({
      where: { status: RentalStatus.COMPLETED, completedAt: { gte: since } },
      select: {
        finalTotal: true,
        platformGrossRevenue: true,
        platformNetRevenue: true,
        promoPlatformCost: true,
        completedAt: true
      }
    }),
    prisma.operatingExpense.findMany({
      where: { incurredAt: { gte: since }, category: { not: "PROMO_SUBSIDY" } },
      select: { amount: true, incurredAt: true }
    }),
    prisma.customerWalletTransaction.findMany({
      where: { type: "REFUND", status: "COMPLETED", createdAt: { gte: since } },
      select: { amount: true, createdAt: true }
    })
  ]);

  const dailyFinancials = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    const dayRentals = recentRentals.filter((r) => r.completedAt?.toISOString().startsWith(day));
    const dayExpenses = recentExpenses
      .filter((e) => e.incurredAt.toISOString().startsWith(day))
      .reduce((s, e) => s + Number(e.amount), 0);
    const dayRefunds = recentRefunds
      .filter((r) => r.createdAt.toISOString().startsWith(day))
      .reduce((s, r) => s + Number(r.amount), 0);

    const summary = computePlatformProfitSummary({
      gmv: dayRentals.reduce((s, r) => s + Number(r.finalTotal ?? 0), 0),
      depositHeld: 0,
      platformGrossRevenue: dayRentals.reduce((s, r) => s + Number(r.platformGrossRevenue), 0),
      platformNetRevenue: dayRentals.reduce((s, r) => s + Number(r.platformNetRevenue), 0),
      refundedRevenue: dayRefunds,
      withholdingTaxAmount: 0,
      operatingExpenses: dayExpenses,
      promoSubsidyCost: dayRentals.reduce((s, r) => s + Number(r.promoPlatformCost), 0)
    });
    return {
      day,
      grossRevenue: summary.platformGrossRevenue,
      netRevenue: summary.platformNetRevenue,
      operatingExpenses: summary.operatingExpenses + summary.promoSubsidyCost,
      netProfit: summary.netOperatingProfit,
      gmv: summary.gmv
    };
  });

  const statusCounts = await prisma.rentalBooking.groupBy({ by: ["status"], _count: true });
  const totals = computePlatformProfitSummary({
    gmv: rentalAgg._sum.finalTotal,
    depositHeld: walletHoldAgg._sum.heldBalance,
    platformGrossRevenue: rentalAgg._sum.platformGrossRevenue,
    platformNetRevenue: rentalAgg._sum.platformNetRevenue,
    refundedRevenue: refundAgg._sum.amount,
    withholdingTaxAmount: withholdingAgg._sum.taxAmount,
    operatingExpenses: expenseAgg._sum.amount,
    promoSubsidyCost: rentalAgg._sum.promoPlatformCost
  });

  return {
    dailyFinancials,
    statusCounts: statusCounts.map((item) => ({ status: item.status, count: item._count })),
    totalUsers,
    totalOwners,
    totalDrivers,
    totalVehicles,
    platformVehicles,
    partnerVehicles,
    activeRentals,
    completedRentals,
    cancelledRentals,
    disputedRentals,
    pendingKycCount,
    ...totals
  };
}

export async function listUsers(query: ListQuery) {
  const where = {
    AND: [
      query.status ? { status: query.status as never } : {},
      query.search
        ? {
            OR: [
              { username: { contains: query.search } },
              { phone: { contains: query.search } },
              { fullName: { contains: query.search } },
              { email: { contains: query.search } }
            ]
          }
        : {}
    ]
  };
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      include: { roles: { include: { role: true } } },
      orderBy: { createdAt: "desc" },
      ...pagination(query)
    }),
    prisma.user.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function createUserByAdmin(
  input: {
    username: string;
    fullName: string;
    phone: string;
    email?: string | null;
    password: string;
    roleName: "CUSTOMER" | "ADMIN";
  },
  actorId: string
) {
  const username = input.username.trim().toLowerCase();
  const phone = input.phone.trim();
  const email = input.email?.trim().toLowerCase() || null;

  const conflict = await prisma.user.findFirst({
    where: { OR: [{ username }, { phone }, ...(email ? [{ email }] : [])] },
    select: { username: true, phone: true, email: true }
  });
  if (conflict) {
    if (conflict.username === username) {
      throw new ApiError(409, "USERNAME_ALREADY_EXISTS", "Tên tài khoản đã được sử dụng.");
    }
    if (conflict.phone === phone) {
      throw new ApiError(409, "PHONE_ALREADY_EXISTS", "Số điện thoại đã được sử dụng.");
    }
    throw new ApiError(409, "EMAIL_ALREADY_EXISTS", "Địa chỉ thư điện tử này đã được sử dụng.");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const created = await prisma.$transaction(async (tx) => {
    const role = await tx.role.upsert({
      where: { name: input.roleName },
      create: {
        name: input.roleName,
        label: input.roleName === "ADMIN" ? "Quan tri vien" : "Khach hang"
      },
      update: {}
    });
    const user = await tx.user.create({
      data: {
        username,
        phone,
        email,
        fullName: input.fullName.trim(),
        passwordHash,
        roles: { create: { roleId: role.id } },
        ...(input.roleName === "CUSTOMER" ? { customerProfile: { create: {} } } : {})
      },
      include: { roles: { include: { role: true } } }
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "USER_CREATED_BY_ADMIN",
        entityType: "USER",
        entityId: user.id,
        metadata: { username, phone, roleName: input.roleName }
      }
    });
    return user;
  });

  emitAdmin();
  return created;
}

export async function updateUserStatus(id: string, status: "ACTIVE" | "LOCKED" | "DELETED", actorId: string) {
  const user = await prisma.user.update({ where: { id }, data: { status } });
  await prisma.auditLog.create({
    data: {
      actorId,
      action: "USER_STATUS_UPDATED",
      entityType: "USER",
      entityId: id,
      metadata: { status }
    }
  });
  return user;
}

export async function listOwners(query: ListQuery) {
  const where = {
    AND: [
      query.status ? { verificationStatus: query.status as never } : {},
      query.search
        ? {
            OR: [
              { businessName: { contains: query.search } },
              {
                user: {
                  OR: [{ phone: { contains: query.search } }, { fullName: { contains: query.search } }]
                }
              }
            ]
          }
        : {}
    ]
  };
  const [items, total] = await Promise.all([
    prisma.ownerProfile.findMany({
      where,
      include: { user: true, wallet: true, _count: { select: { vehicles: true, rentals: true } } },
      orderBy: { createdAt: "desc" },
      ...pagination(query)
    }),
    prisma.ownerProfile.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function approveOwner(id: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.ownerProfile.update({
      where: { id },
      data: { verificationStatus: VerificationStatus.APPROVED, approvedAt: new Date() },
      include: { user: true }
    });
    await tx.auditLog.create({
      data: { actorId, action: "OWNER_APPROVED", entityType: "OWNER", entityId: id }
    });
    return updated;
  });
}

export async function rejectOwner(id: string, reason: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.ownerProfile.update({
      where: { id },
      data: { verificationStatus: VerificationStatus.REJECTED },
      include: { user: true }
    });
    await tx.auditLog.create({
      data: { actorId, action: "OWNER_REJECTED", entityType: "OWNER", entityId: id, metadata: { reason } }
    });
    return updated;
  });
}

export async function updateOwner(
  id: string,
  input: {
    fullName?: string;
    phone?: string;
    email?: string | null;
    businessName?: string | null;
    identityNumber?: string;
    taxCode?: string | null;
    taxProfileType?: "INDIVIDUAL" | "BUSINESS";
    commissionRate?: number | null;
  },
  actorId: string
) {
  const existing = await prisma.ownerProfile.findUnique({
    where: { id },
    include: { user: true }
  });
  if (!existing) throw new ApiError(404, "OWNER_NOT_FOUND", "Không tìm thấy chủ xe.");

  const nextPhone = input.phone?.trim();
  const nextEmail = input.email === undefined ? undefined : input.email?.trim().toLowerCase() || null;

  if (nextPhone && nextPhone !== existing.user.phone) {
    const conflict = await prisma.user.findUnique({ where: { phone: nextPhone }, select: { id: true } });
    if (conflict) throw new ApiError(409, "PHONE_ALREADY_EXISTS", "Số điện thoại đã được sử dụng.");
  }
  if (nextEmail && nextEmail !== existing.user.email) {
    const conflict = await prisma.user.findUnique({ where: { email: nextEmail }, select: { id: true } });
    if (conflict) throw new ApiError(409, "EMAIL_ALREADY_EXISTS", "Địa chỉ thư điện tử này đã được sử dụng.");
  }

  const userPatch = {
    ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
    ...(nextPhone !== undefined ? { phone: nextPhone } : {}),
    ...(nextEmail !== undefined ? { email: nextEmail } : {})
  };
  const ownerPatch = {
    ...(input.businessName !== undefined ? { businessName: input.businessName?.trim() || null } : {}),
    ...(input.identityNumber !== undefined ? { identityNumber: input.identityNumber.trim() } : {}),
    ...(input.taxCode !== undefined ? { taxCode: input.taxCode?.trim() || null } : {}),
    ...(input.taxProfileType !== undefined ? { taxProfileType: input.taxProfileType } : {}),
    ...(input.commissionRate !== undefined ? { commissionRate: input.commissionRate } : {})
  };

  const updated = await prisma.$transaction(async (tx) => {
    if (Object.keys(userPatch).length) {
      await tx.user.update({ where: { id: existing.userId }, data: userPatch });
    }
    const owner = await tx.ownerProfile.update({
      where: { id },
      data: ownerPatch,
      include: { user: true, wallet: true, _count: { select: { vehicles: true, rentals: true } } }
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "OWNER_UPDATED",
        entityType: "OWNER",
        entityId: id,
        metadata: { updatedFields: Object.keys(input) }
      }
    });
    return owner;
  });
  emitAdmin();
  return updated;
}

export async function listDrivers(query: ListQuery) {
  const where = {
    AND: [
      query.status ? { verificationStatus: query.status as never } : {},
      query.search
        ? {
            user: {
              OR: [{ phone: { contains: query.search } }, { fullName: { contains: query.search } }]
            }
          }
        : {}
    ]
  };
  const [items, total] = await Promise.all([
    prisma.driverProfile.findMany({
      where,
      include: { user: true, wallet: true, location: true },
      orderBy: { createdAt: "desc" },
      ...pagination(query)
    }),
    prisma.driverProfile.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function getDriver(id: string) {
  const driver = await prisma.driverProfile.findUnique({
    where: { id },
    include: { user: true, documents: true, wallet: true, location: true }
  });
  if (!driver) throw new ApiError(404, "DRIVER_NOT_FOUND", "Không tìm thấy tài xế.");
  return driver;
}

export async function updateDriver(
  id: string,
  input: {
    fullName?: string;
    phone?: string;
    email?: string | null;
    licenseNumber?: string;
    licenseClass?: string;
    identityNumber?: string;
    employmentType?: "COMPANY_STAFF" | "FREELANCE_PARTNER";
    experienceYears?: number;
    languages?: string | null;
    transmissionSupported?: "AUTO" | "MANUAL" | "BOTH";
    supportsPrivateDriver?: boolean;
    privateHourlyRate?: number;
    privateDailyRate?: number;
    privateIntercityRate?: number;
    bio?: string | null;
  },
  actorId: string
) {
  const existing = await prisma.driverProfile.findUnique({
    where: { id },
    include: { user: true }
  });
  if (!existing) throw new ApiError(404, "DRIVER_NOT_FOUND", "Không tìm thấy tài xế.");

  const nextPhone = input.phone?.trim();
  const nextEmail = input.email === undefined ? undefined : input.email?.trim().toLowerCase() || null;

  if (nextPhone && nextPhone !== existing.user.phone) {
    const conflict = await prisma.user.findUnique({ where: { phone: nextPhone }, select: { id: true } });
    if (conflict) throw new ApiError(409, "PHONE_ALREADY_EXISTS", "Số điện thoại đã được sử dụng.");
  }
  if (nextEmail && nextEmail !== existing.user.email) {
    const conflict = await prisma.user.findUnique({ where: { email: nextEmail }, select: { id: true } });
    if (conflict) throw new ApiError(409, "EMAIL_ALREADY_EXISTS", "Địa chỉ thư điện tử này đã được sử dụng.");
  }

  const userPatch = {
    ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
    ...(nextPhone !== undefined ? { phone: nextPhone } : {}),
    ...(nextEmail !== undefined ? { email: nextEmail } : {})
  };
  const driverPatch = {
    ...(input.licenseNumber !== undefined ? { licenseNumber: input.licenseNumber.trim() } : {}),
    ...(input.licenseClass !== undefined ? { licenseClass: input.licenseClass.trim().toUpperCase() } : {}),
    ...(input.identityNumber !== undefined ? { identityNumber: input.identityNumber.trim() } : {}),
    ...(input.employmentType !== undefined ? { employmentType: input.employmentType } : {}),
    ...(input.experienceYears !== undefined ? { experienceYears: input.experienceYears } : {}),
    ...(input.languages !== undefined ? { languages: input.languages?.trim() || null } : {}),
    ...(input.transmissionSupported !== undefined
      ? { transmissionSupported: input.transmissionSupported }
      : {}),
    ...(input.supportsPrivateDriver !== undefined
      ? { supportsPrivateDriver: input.supportsPrivateDriver }
      : {}),
    ...(input.privateHourlyRate !== undefined ? { privateHourlyRate: input.privateHourlyRate } : {}),
    ...(input.privateDailyRate !== undefined ? { privateDailyRate: input.privateDailyRate } : {}),
    ...(input.privateIntercityRate !== undefined ? { privateIntercityRate: input.privateIntercityRate } : {}),
    ...(input.bio !== undefined ? { bio: input.bio?.trim() || null } : {})
  };

  const updated = await prisma.$transaction(async (tx) => {
    if (Object.keys(userPatch).length) {
      await tx.user.update({ where: { id: existing.userId }, data: userPatch });
    }
    const driver = await tx.driverProfile.update({
      where: { id },
      data: driverPatch,
      include: { user: true, wallet: true, location: true }
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "DRIVER_UPDATED",
        entityType: "DRIVER",
        entityId: id,
        metadata: { updatedFields: Object.keys(input) }
      }
    });
    return driver;
  });
  emitAdmin();
  return updated;
}

export async function createOwner(
  input: {
    fullName: string;
    phone: string;
    email?: string | null;
    password?: string;
    businessName?: string | null;
    identityNumber: string;
    taxCode?: string | null;
    taxProfileType: "INDIVIDUAL" | "BUSINESS";
    commissionRate?: number | null;
    verificationStatus: "PENDING" | "APPROVED";
  },
  actorId: string
) {
  const passwordHash = await bcrypt.hash(input.password || "GoRent@1234", 12);
  const createdOwner = await prisma.$transaction(async (tx) => {
    const user = await resolveOrCreatePartnerUserTx(tx, {
      phone: input.phone,
      email: input.email,
      fullName: input.fullName,
      passwordHash,
      roleName: "OWNER",
      roleLabel: "Chu xe doi tac"
    });
    if (user.ownerProfile) {
      throw new ApiError(409, "OWNER_PROFILE_EXISTS", "Số điện thoại này đã có hồ sơ chủ xe.");
    }
    const status =
      input.verificationStatus === "APPROVED" ? VerificationStatus.APPROVED : VerificationStatus.PENDING;
    const owner = await tx.ownerProfile.create({
      data: {
        userId: user.id,
        businessName: input.businessName?.trim() || null,
        identityNumber: input.identityNumber.trim(),
        taxCode: input.taxCode?.trim() || null,
        taxProfileType: input.taxProfileType,
        commissionRate: input.commissionRate ?? 0.15,
        verificationStatus: status,
        approvedAt: status === VerificationStatus.APPROVED ? new Date() : null,
        wallet: { create: {} }
      },
      include: { user: true, wallet: true, _count: { select: { vehicles: true, rentals: true } } }
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "OWNER_CREATED",
        entityType: "OWNER",
        entityId: owner.id,
        metadata: { phone: user.phone, verificationStatus: status }
      }
    });
    return owner;
  });
  emitAdmin();
  return createdOwner;
}

export async function approveDriver(id: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.driverProfile.update({
      where: { id },
      data: { verificationStatus: VerificationStatus.APPROVED, approvedAt: new Date() },
      include: { user: true }
    });
    await tx.auditLog.create({
      data: { actorId, action: "DRIVER_APPROVED", entityType: "DRIVER", entityId: id }
    });
    return updated;
  });
}

export async function createDriver(
  input: {
    fullName: string;
    phone: string;
    email?: string | null;
    password?: string;
    licenseNumber: string;
    licenseClass: string;
    identityNumber: string;
    employmentType: "COMPANY_STAFF" | "FREELANCE_PARTNER";
    experienceYears: number;
    languages?: string | null;
    transmissionSupported: "AUTO" | "MANUAL" | "BOTH";
    supportsPrivateDriver: boolean;
    privateHourlyRate: number;
    privateDailyRate: number;
    privateIntercityRate: number;
    bio?: string | null;
    verificationStatus: "PENDING" | "APPROVED";
  },
  actorId: string
) {
  const passwordHash = await bcrypt.hash(input.password || "GoRent@1234", 12);
  const createdDriver = await prisma.$transaction(async (tx) => {
    const user = await resolveOrCreatePartnerUserTx(tx, {
      phone: input.phone,
      email: input.email,
      fullName: input.fullName,
      passwordHash,
      roleName: "DRIVER",
      roleLabel: "Tai xe / Giao nhan"
    });
    if (user.driverProfile) {
      throw new ApiError(409, "DRIVER_PROFILE_EXISTS", "Số điện thoại này đã có hồ sơ tài xế.");
    }
    const status =
      input.verificationStatus === "APPROVED" ? VerificationStatus.APPROVED : VerificationStatus.PENDING;
    const driver = await tx.driverProfile.create({
      data: {
        userId: user.id,
        licenseNumber: input.licenseNumber.trim(),
        licenseClass: input.licenseClass.trim().toUpperCase(),
        identityNumber: input.identityNumber.trim(),
        employmentType: input.employmentType,
        experienceYears: input.experienceYears,
        languages: input.languages?.trim() || "Tiếng Việt",
        transmissionSupported: input.transmissionSupported,
        supportsPrivateDriver: input.supportsPrivateDriver,
        privateHourlyRate: input.privateHourlyRate,
        privateDailyRate: input.privateDailyRate,
        privateIntercityRate: input.privateIntercityRate,
        bio: input.bio?.trim() || null,
        verificationStatus: status,
        approvedAt: status === VerificationStatus.APPROVED ? new Date() : null,
        wallet: { create: {} }
      },
      include: { user: true, wallet: true, location: true }
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "DRIVER_CREATED",
        entityType: "DRIVER",
        entityId: driver.id,
        metadata: { phone: user.phone, verificationStatus: status }
      }
    });
    return driver;
  });
  emitAdmin();
  return createdDriver;
}

export async function rejectDriver(id: string, reason: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const changed = await tx.driverProfile.updateMany({
      where: { id, onlineStatus: { not: DriverOnlineStatus.BUSY } },
      data: { verificationStatus: VerificationStatus.REJECTED, onlineStatus: DriverOnlineStatus.OFFLINE }
    });
    if (!changed.count) {
      const exists = await tx.driverProfile.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw new ApiError(404, "DRIVER_NOT_FOUND", "Không tìm thấy tài xế.");
      throw new ApiError(
        409,
        "DRIVER_BUSY",
        "Tài xế đang thực hiện chuyến xe. Vui lòng thử lại sau khi chuyến đi kết thúc."
      );
    }
    const driver = await tx.driverProfile.findUniqueOrThrow({ where: { id } });
    await tx.auditLog.create({
      data: { actorId, action: "DRIVER_REJECTED", entityType: "DRIVER", entityId: id, metadata: { reason } }
    });
    return driver;
  });
}

export async function listAllVehicleTypes() {
  return prisma.vehicleType.findMany({ orderBy: [{ category: "asc" }, { capacity: "asc" }] });
}

export async function createVehicleType(input: Prisma.VehicleTypeCreateInput, actorId: string) {
  const created = await prisma.vehicleType.create({ data: input });
  await prisma.auditLog.create({
    data: { actorId, action: "VEHICLE_TYPE_CREATED", entityType: "VEHICLE_TYPE", entityId: created.id }
  });
  return created;
}

export async function updateVehicleType(id: string, input: Prisma.VehicleTypeUpdateInput, actorId: string) {
  const updated = await prisma.vehicleType.update({ where: { id }, data: input });
  await prisma.auditLog.create({
    data: { actorId, action: "VEHICLE_TYPE_UPDATED", entityType: "VEHICLE_TYPE", entityId: id }
  });
  return updated;
}

export async function createPlatformVehicle(input: any, actorId: string) {
  const { imageUrl, ownerId, ownershipType, registrationStatus, ...data } = input;
  const effectiveOwnership = ownerId ? "PARTNER" : (ownershipType ?? "PLATFORM");
  if (effectiveOwnership === "PARTNER") {
    if (!ownerId) {
      throw new ApiError(400, "OWNER_REQUIRED", "Vui lòng chọn chủ xe đối tác.");
    }
    const owner = await prisma.ownerProfile.findUnique({ where: { id: ownerId }, select: { id: true } });
    if (!owner) {
      throw new ApiError(404, "OWNER_NOT_FOUND", "Không tìm thấy hồ sơ chủ xe.");
    }
  }
  const created = await prisma.vehicle.create({
    data: {
      ...data,
      ownershipType: effectiveOwnership,
      ownerId: effectiveOwnership === "PARTNER" ? ownerId : null,
      registrationStatus: effectiveOwnership === "PARTNER" ? "PENDING" : (registrationStatus ?? "APPROVED"),
      isActive: true,
      ...(imageUrl ? { images: { create: { angle: "EXTERIOR", imageUrl, sortOrder: 0 } } } : {})
    },
    include: { vehicleType: true, images: true, owner: { include: { user: true } } }
  });
  await prisma.auditLog.create({
    data: {
      actorId,
      action: effectiveOwnership === "PARTNER" ? "PARTNER_VEHICLE_CREATED" : "PLATFORM_VEHICLE_CREATED",
      entityType: "VEHICLE",
      entityId: created.id,
      metadata: { plateNumber: created.plateNumber, ownershipType: effectiveOwnership }
    }
  });
  emitAdmin();
  return created;
}

export async function updatePlatformVehicle(id: string, input: any, actorId: string) {
  const { imageUrl: _ignored, ...data } = input;
  const updated = await prisma.vehicle.update({
    where: { id },
    data,
    include: { vehicleType: true, images: true, owner: { include: { user: true } } }
  });
  await prisma.auditLog.create({
    data: { actorId, action: "VEHICLE_UPDATED", entityType: "VEHICLE", entityId: id }
  });
  return updated;
}

export async function listRentals(query: ListQuery) {
  const where: Prisma.RentalBookingWhereInput = {
    AND: [
      query.status ? { status: query.status as never } : {},
      query.rentalMode ? { rentalMode: query.rentalMode } : {},
      query.ownershipType ? { vehicle: { ownershipType: query.ownershipType } } : {},
      query.search
        ? {
            OR: [
              { bookingCode: { contains: query.search } },
              { customer: { fullName: { contains: query.search } } },
              { vehicle: { plateNumber: { contains: query.search } } },
              { driver: { user: { fullName: { contains: query.search } } } }
            ]
          }
        : {}
    ]
  };
  const [items, total] = await Promise.all([
    prisma.rentalBooking.findMany({
      where,
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
        vehicle: { include: { vehicleType: true } },
        owner: { include: { user: { select: { id: true, fullName: true } } } },
        driver: { include: { user: { select: { id: true, fullName: true } } } },
        payments: true
      },
      orderBy: { createdAt: "desc" },
      ...pagination(query)
    }),
    prisma.rentalBooking.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function getRental(id: string) {
  const rental = await prisma.rentalBooking.findUnique({ where: { id }, include: rentalInclude });
  if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê xe.");
  return rental;
}

export async function assignDriverToRental(rentalId: string, driverId: string, actorId: string) {
  const updated = await prisma.$transaction(
    async (tx) => {
      const found = await tx.rentalBooking.findUnique({ where: { id: rentalId } });
      if (!found) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê");
      await tx.rentalBooking.update({ where: { id: rentalId }, data: { updatedAt: new Date() } });
      const rental = await tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId } });
      if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê.");
      if (!["CONFIRMED", "DRIVER_ASSIGNED", "PENDING_CONFIRMATION"].includes(rental.status)) {
        throw new ApiError(
          409,
          "RENTAL_INVALID_STATUS",
          "Trạng thái hiện tại của đơn không cho phép phân công tài xế."
        );
      }
      await assertDriverAvailableTx(tx, driverId, rental.pickupAt, rental.returnAt, rentalId);
      const nextStatus =
        rental.status === "PENDING_CONFIRMATION" ? "PENDING_CONFIRMATION" : "DRIVER_ASSIGNED";
      const res = await tx.rentalBooking.update({
        where: { id: rentalId },
        data: { driverId, status: nextStatus },
        include: rentalInclude
      });
      await tx.rentalStatusLog.create({
        data: {
          rentalId,
          fromStatus: rental.status,
          toStatus: nextStatus,
          changedById: actorId,
          note: `Phân công tài xế ${driverId}`
        }
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: "RENTAL_DRIVER_ASSIGNED",
          entityType: "RENTAL",
          entityId: rentalId,
          metadata: { driverId }
        }
      });
      return res;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );
  await notifyRental(rentalId, "rental.status.changed");
  return updated;
}

export async function resolveRentalDispute(rentalId: string, actorId: string, input: Decision) {
  const settled = await prisma.$transaction(
    async (tx) => {
      await lockRentalForChange(tx, rentalId);
      const rental = await tx.rentalBooking.findUnique({ where: { id: rentalId } });
      if (!rental || rental.status !== "DISPUTED") {
        throw new ApiError(409, "RENTAL_NOT_DISPUTED", "Đơn thuê không còn trong trạng thái tranh chấp.");
      }
      const taxSnap = (rental.taxSnapshot ?? {}) as { vatRate?: number };
      const vatRate = Number(taxSnap.vatRate ?? rental.vatRate ?? 0.1);

      const openCharges = await tx.rentalExtraCharge.findMany({
        where: { rentalId, status: { in: ["PROPOSED", "DISPUTED"] } }
      });
      const decisions = decideCharges(openCharges, input);
      if (rental.paymentMethod === "CASH" && !input.cashReceived)
        throw new ApiError(422, "CASH_UNCONFIRMED", "Hãy xác nhận đã thực nhận đủ tiền mặt trước khi chốt.");
      const evidence = await tx.auditLog.findMany({
        where: { entityType: "RENTAL", entityId: rentalId, action: "RENTAL_DISPUTE_EVIDENCE" },
        select: { metadata: true }
      });
      if (input.version !== evidence.length)
        throw new ApiError(
          409,
          "DISPUTE_CHANGED",
          "Hồ sơ vừa có phản hồi mới. Hãy tải lại và xem trước khi quyết định."
        );
      const roles = evidence.map((row) => (row.metadata as Prisma.JsonObject).role);
      if (
        ((rental.ownerId && !roles.includes("OWNER")) || (rental.driverId && !roles.includes("DRIVER"))) &&
        !input.missingResponseReason
      )
        throw new ApiError(
          422,
          "DISPUTE_RESPONSE_MISSING",
          "Chưa đủ phản hồi từ đối tác. Hãy chờ hoặc ghi rõ lý do xử lý khi thiếu phản hồi."
        );
      if (
        (input.responsibility === "DRIVER" && !rental.driverId) ||
        (input.responsibility === "OWNER" && !rental.ownerId)
      )
        throw new ApiError(422, "DISPUTE_PARTY_INVALID", "Bên chịu trách nhiệm không thuộc chuyến này.");
      for (const item of decisions) {
        const charge = openCharges.find((c) => c.id === item.chargeId)!;
        await tx.rentalExtraCharge.update({
          where: { id: item.chargeId },
          data: {
            status: item.status,
            amount: item.amount,
            vatAmount: charge.taxable ? Math.round(item.amount - item.amount / (1 + vatRate)) : 0,
            resolvedById: actorId,
            resolutionNote: item.note
          }
        });
      }
      const result = await finalizeRentalSettlementTx(
        tx,
        rentalId,
        actorId,
        "Đã giải quyết tranh chấp. " + input.note.slice(0, 150)
      );
      const ledger = await tx.customerWalletTransaction.aggregate({
        where: { rentalId, type: { in: ["CAPTURE", "RECEIVABLE"] } },
        _sum: { availableDelta: true, platformReceivableDelta: true }
      });
      await tx.supportTicket.updateMany({
        where: { rentalId, ticketNo: { startsWith: "TK-DSP-" } },
        data: { assignedToId: actorId, status: "RESOLVED", resolution: input.note }
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: "RENTAL_DISPUTE_RESOLVED",
          entityType: "RENTAL",
          entityId: rentalId,
          metadata: {
            role: "ADMIN",
            responsibility: input.responsibility,
            version: input.version,
            note: input.note,
            missingResponseReason: input.missingResponseReason ?? null,
            decisions,
            settlement: {
              method: result.paymentMethod,
              cashReceived: result.paymentMethod === "CASH" && input.cashReceived === true,
              extraCaptured: Math.max(0, -Number(ledger._sum.availableDelta ?? 0)),
              receivable: Number(ledger._sum.platformReceivableDelta ?? 0),
              held: Number(result.depositHeldAmount),
              deducted: Number(result.depositDeductedAmount),
              refundable: Number(result.depositRefundedAmount),
              extras: Number(result.extraChargesTotal),
              total: Number(result.finalTotal)
            }
          }
        }
      });
      return result;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );

  await notifyRental(rentalId, "rental.status.changed");
  return settled;
}

export async function cancelRental(id: string, reason: string, actorId: string) {
  const updated = await prisma.$transaction(async (tx) => {
    await lockRentalForChange(tx, id);
    const rental = await tx.rentalBooking.findUnique({ where: { id } });
    if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê.");
    const nonCancellable: RentalStatus[] = [
      "DISPUTED",
      "COMPLETED",
      "CANCELLED_BY_CUSTOMER",
      "CANCELLED_BY_OWNER",
      "CANCELLED_BY_SYSTEM",
      "EXPIRED"
    ];
    if (await tx.rentalLeg.count({ where: { rentalId: id } }))
      throw new ApiError(
        409,
        "LEGS_REQUIRE_SETTLEMENT",
        "Đơn đã đổi xe giữa chuyến. Hãy lập biên bản trả xe để quyết toán các chặng."
      );
    if (nonCancellable.includes(rental.status)) {
      throw new ApiError(409, "RENTAL_INVALID_STATUS", "Không thể hủy đơn ở trạng thái hiện tại.");
    }
    const cancelled = await tx.rentalBooking.update({
      where: { id },
      data: {
        status: RentalStatus.CANCELLED_BY_SYSTEM,
        cancelledAt: new Date(),
        cancelReason: reason,
        cancellationFee: 0,
        finalTotal: 0,
        depositRefundedAmount: Number(rental.depositHeldAmount)
      },
      include: rentalInclude
    });
    if (cancelled.driverId) {
      await tx.driverProfile.update({
        where: { id: cancelled.driverId },
        data: { onlineStatus: DriverOnlineStatus.ONLINE }
      });
    }
    await tx.rentalStatusLog.create({
      data: {
        rentalId: id,
        fromStatus: rental.status,
        toStatus: RentalStatus.CANCELLED_BY_SYSTEM,
        changedById: actorId,
        note: reason
      }
    });
    await tx.promotionUsage.deleteMany({ where: { rentalId: id } });
    await settleCancelledRentalPayment(tx, id, 0, actorId);
    await tx.auditLog.create({
      data: {
        actorId,
        action: "RENTAL_CANCELLED_BY_ADMIN",
        entityType: "RENTAL",
        entityId: id,
        metadata: { reason }
      }
    });
    return cancelled;
  });

  await notifyRental(id, "rental.status.changed");
  return updated;
}

export async function listOperatingExpenses(query: {
  search?: string;
  vehicleId?: string;
  category?: string;
  page: number;
  limit: number;
}) {
  const search = query.search?.trim();
  const where: Prisma.OperatingExpenseWhereInput = {
    AND: [
      query.vehicleId ? { vehicleId: query.vehicleId } : {},
      query.category ? { category: query.category as never } : {},
      search
        ? {
            OR: [
              { description: { contains: search } },
              {
                vehicle: {
                  OR: [
                    { plateNumber: { contains: search } },
                    { brand: { contains: search } },
                    { model: { contains: search } }
                  ]
                }
              },
              { rental: { bookingCode: { contains: search } } }
            ]
          }
        : {}
    ]
  };
  const [items, total, sum] = await Promise.all([
    prisma.operatingExpense.findMany({
      where,
      include: {
        vehicle: { select: { id: true, plateNumber: true, brand: true, model: true, ownershipType: true } },
        rental: { select: { id: true, bookingCode: true } },
        recordedBy: { select: { id: true, fullName: true } }
      },
      orderBy: { incurredAt: "desc" },
      ...pagination(query)
    }),
    prisma.operatingExpense.count({ where }),
    prisma.operatingExpense.aggregate({ where, _sum: { amount: true } })
  ]);
  return { items, total, totalAmount: Number(sum._sum.amount ?? 0), page: query.page, limit: query.limit };
}

export async function createOperatingExpense(input: any, actorId: string) {
  const created = await prisma.$transaction(async (tx) => {
    const exp = await tx.operatingExpense.create({
      data: { ...input, recordedById: actorId },
      include: { vehicle: { select: { id: true, plateNumber: true, brand: true, model: true } } }
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "OPERATING_EXPENSE_RECORDED",
        entityType: "OPERATING_EXPENSE",
        entityId: exp.id,
        metadata: { category: exp.category, amount: Number(exp.amount), vehicleId: exp.vehicleId }
      }
    });
    return exp;
  });
  emitAdmin();
  return created;
}

export async function deleteOperatingExpense(id: string, actorId: string) {
  await prisma.$transaction(async (tx) => {
    const deleted = await tx.operatingExpense.deleteMany({ where: { id } });
    if (!deleted.count) throw new ApiError(404, "EXPENSE_NOT_FOUND", "Không tìm thấy khoản chi phí.");
    await tx.auditLog.create({
      data: { actorId, action: "OPERATING_EXPENSE_DELETED", entityType: "OPERATING_EXPENSE", entityId: id }
    });
  });
  emitAdmin();
  return { deleted: true };
}

export async function listPayments(query: ListQuery) {
  const search = query.search?.trim();
  const where: Prisma.PaymentWhereInput = {
    AND: [
      query.status ? { status: query.status as never } : {},
      search
        ? {
            OR: [
              { paymentReference: { contains: search } },
              { providerTransactionId: { contains: search } },
              { rental: { bookingCode: { contains: search } } },
              {
                customer: {
                  OR: [{ fullName: { contains: search } }, { phone: { contains: search } }]
                }
              }
            ]
          }
        : {}
    ]
  };
  const [items, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        rental: { select: { id: true, bookingCode: true, status: true } },
        customer: { select: { id: true, fullName: true, phone: true } }
      },
      orderBy: { createdAt: "desc" },
      ...pagination(query)
    }),
    prisma.payment.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function revenueReport() {
  const [dash, byMethod, taxByRule, expenseByCategory] = await Promise.all([
    dashboard(),
    prisma.payment.groupBy({
      by: ["method"],
      where: { status: { in: [PaymentStatus.PAID, PaymentStatus.PARTIALLY_PAID, PaymentStatus.REFUNDED] } },
      _sum: { capturedAmount: true, refundedAmount: true },
      _count: true
    }),
    prisma.taxWithholding.groupBy({
      by: ["payeeType", "taxRuleCode"],
      _sum: { taxAmount: true, taxableBase: true },
      _count: true
    }),
    prisma.operatingExpense.groupBy({
      by: ["category"],
      _sum: { amount: true },
      _count: true
    })
  ]);

  return {
    summary: {
      gmv: dash.gmv,
      depositHeld: dash.depositHeld,
      platformGrossRevenue: dash.platformGrossRevenue,
      outputVatAmount: dash.outputVatAmount,
      platformNetRevenue: dash.platformNetRevenue,
      refundedRevenue: dash.refundedRevenue,
      withholdingTaxAmount: dash.withholdingTaxAmount,
      operatingExpenses: dash.operatingExpenses,
      promoSubsidyCost: dash.promoSubsidyCost,
      netOperatingProfit: dash.netOperatingProfit
    },
    byMethod: byMethod.map((item) => ({
      method: item.method,
      count: item._count,
      capturedAmount: Number(item._sum.capturedAmount ?? 0),
      refundedAmount: Number(item._sum.refundedAmount ?? 0)
    })),
    taxWithholdings: taxByRule.map((t) => ({
      payeeType: t.payeeType,
      taxRuleCode: t.taxRuleCode,
      count: t._count,
      taxableBase: Number(t._sum.taxableBase ?? 0),
      taxAmount: Number(t._sum.taxAmount ?? 0)
    })),
    expensesByCategory: expenseByCategory.map((e) => ({
      category: e.category,
      count: e._count,
      amount: Number(e._sum.amount ?? 0)
    }))
  };
}
