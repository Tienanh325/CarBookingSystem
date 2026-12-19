import { prisma } from "../../config/prisma";
import { emitAdmin, emitToRental, notifyRental } from "../../realtime/socket";
import { ApiError } from "../../utils/api-error";
import { lockRentalForChange } from "../rentals/rental-lock";
import { rentalInclude } from "../rentals/rental.service";
import { activeRentalLockWhere } from "../vehicles/vehicle.service";
import { getDriverWallet } from "../wallets/wallet.service";

export async function listAvailableDrivers(query: {
  pickupAt?: Date;
  returnAt?: Date;
  transmission?: "AUTO" | "MANUAL";
  englishSpeaking?: boolean;
}) {
  const scheduleOverlap =
    query.pickupAt && query.returnAt && query.returnAt > query.pickupAt
      ? {
          rentals: {
            none: {
              ...activeRentalLockWhere(),
              pickupAt: { lt: query.returnAt },
              returnAt: { gt: query.pickupAt }
            }
          }
        }
      : {};

  return prisma.driverProfile.findMany({
    where: {
      verificationStatus: "APPROVED",
      supportsPrivateDriver: true,
      ...(query.transmission ? { transmissionSupported: { in: [query.transmission, "BOTH"] } } : {}),
      ...(query.englishSpeaking ? { languages: { contains: "Anh" } } : {}),
      ...scheduleOverlap
    },
    select: {
      id: true,
      licenseClass: true,
      employmentType: true,
      onlineStatus: true,
      ratingAvg: true,
      ratingCount: true,
      totalRentals: true,
      experienceYears: true,
      bio: true,
      languages: true,
      transmissionSupported: true,
      privateHourlyRate: true,
      privateDailyRate: true,
      privateIntercityRate: true,
      user: { select: { id: true, fullName: true, avatarUrl: true } }
    },
    orderBy: [{ ratingAvg: "desc" }, { totalRentals: "desc" }],
    take: 24
  });
}

export async function getMe(userId: string) {
  const driver = await prisma.driverProfile.findUnique({
    where: { userId },
    include: { user: true, location: true, wallet: true, documents: { orderBy: { createdAt: "desc" } } }
  });
  if (!driver) throw new ApiError(404, "DRIVER_PROFILE_NOT_FOUND", "Chua co ho so tai xe");
  return driver;
}

export async function registerDriver(
  userId: string,
  input: {
    licenseNumber: string;
    licenseClass: string;
    identityNumber: string;
    employmentType: "COMPANY_STAFF" | "FREELANCE_PARTNER";
  }
) {
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.driverProfile.findUnique({ where: { userId } });
    if (existing) throw new ApiError(409, "DRIVER_PROFILE_EXISTS", "Ho so tai xe da ton tai");
    const role = await tx.role.upsert({
      where: { name: "DRIVER" },
      create: { name: "DRIVER", label: "Tai xe / Giao nhan" },
      update: {}
    });
    await tx.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      create: { userId, roleId: role.id },
      update: {}
    });
    return tx.driverProfile.create({
      data: {
        userId,
        licenseNumber: input.licenseNumber,
        licenseClass: input.licenseClass.toUpperCase(),
        identityNumber: input.identityNumber,
        employmentType: input.employmentType,
        wallet: { create: {} }
      }
    });
  });
  emitAdmin();
  return result;
}

export async function updateMe(
  userId: string,
  input: { licenseNumber?: string; licenseClass?: string; identityNumber?: string }
) {
  const driver = await getMe(userId);
  if (driver.onlineStatus === "BUSY") throw new ApiError(409, "DRIVER_BUSY", "Hay hoan thanh don truoc");
  const result = await prisma.driverProfile.update({
    where: { id: driver.id },
    data: { ...input, verificationStatus: "PENDING", onlineStatus: "OFFLINE" }
  });
  emitAdmin();
  return result;
}

export async function setOnline(userId: string, online: boolean) {
  const result = await prisma.$transaction(async (tx) => {
    const driver = await tx.driverProfile.findUnique({ where: { userId }, include: { location: true } });
    if (!driver) throw new ApiError(404, "DRIVER_PROFILE_NOT_FOUND", "Chua co ho so tai xe");
    if (online && driver.verificationStatus !== "APPROVED") {
      throw new ApiError(403, "DRIVER_NOT_APPROVED", "Ho so tai xe chua duoc duyet");
    }
    if (online && (!driver.location || Date.now() - driver.location.updatedAt.getTime() > 2 * 60_000)) {
      throw new ApiError(
        422,
        "DRIVER_LOCATION_REQUIRED",
        "Vui lòng cập nhật vị trí (GPS) trong vòng 2 phút trước khi bật trực tuyến."
      );
    }
    const changed = await tx.driverProfile.updateMany({
      where: { id: driver.id, onlineStatus: { not: "BUSY" } },
      data: { onlineStatus: online ? "ONLINE" : "OFFLINE" }
    });
    if (!changed.count) throw new ApiError(409, "DRIVER_BUSY", "Dang phuc vu don thue");
    return tx.driverProfile.findUniqueOrThrow({ where: { id: driver.id } });
  });
  emitAdmin();
  return result;
}

export async function updateLocation(
  userId: string,
  input: { lat: number; lng: number; heading?: number; speed?: number }
) {
  const driver = await getMe(userId);
  const [location, rentals] = await prisma.$transaction(async (tx) => {
    const current = await tx.driverLocation.upsert({
      where: { driverId: driver.id },
      create: { driverId: driver.id, ...input },
      update: input
    });
    const assigned = await tx.rentalBooking.findMany({
      where: {
        driverId: driver.id,
        status: { in: ["DRIVER_ASSIGNED", "READY_FOR_HANDOVER", "IN_RENTAL", "OVERDUE"] }
      },
      select: { id: true, status: true }
    });
    const active = assigned.find((r) => r.status === "IN_RENTAL" || r.status === "OVERDUE");
    if (active) {
      await tx.rentalLocationPoint.create({
        data: { rentalId: active.id, lat: input.lat, lng: input.lng, speed: input.speed }
      });
    }
    return [current, assigned] as const;
  });
  rentals.forEach((r) =>
    emitToRental(r.id, "driver.location.updated", {
      rentalId: r.id,
      ...input,
      updatedAt: location.updatedAt
    })
  );
  return location;
}

export async function listAssignments(userId: string) {
  const driver = await getMe(userId);
  return prisma.rentalBooking.findMany({
    where: {
      driverId: driver.id,
      status: {
        in: [
          "CONFIRMED",
          "DRIVER_ASSIGNED",
          "READY_FOR_HANDOVER",
          "IN_RENTAL",
          "OVERDUE",
          "RETURN_INSPECTION"
        ]
      }
    },
    include: rentalInclude,
    orderBy: { pickupAt: "asc" }
  });
}

export async function acceptAssignment(userId: string, rentalId: string) {
  const driver = await getMe(userId);
  const updated = await prisma.$transaction(async (tx) => {
    await lockRentalForChange(tx, rentalId);
    const rental = await tx.rentalBooking.findFirst({
      where: { id: rentalId, driverId: driver.id }
    });
    if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay nhiem vu duoc gan");
    if (!["CONFIRMED", "DRIVER_ASSIGNED"].includes(rental.status)) {
      throw new ApiError(409, "RENTAL_INVALID_STATUS", "Đơn không còn ở trạng thái có thể nhận chuyến.");
    }
    const res = await tx.rentalBooking.update({
      where: { id: rentalId },
      data: { status: "DRIVER_ASSIGNED" },
      include: rentalInclude
    });
    await tx.rentalStatusLog.create({
      data: {
        rentalId,
        fromStatus: rental.status,
        toStatus: "DRIVER_ASSIGNED",
        changedById: userId,
        note: "Tai xe xac nhan nhan lich"
      }
    });
    return res;
  });
  await notifyRental(rentalId, "rental.status.changed");
  return updated;
}

export async function markHeadingToHandover(userId: string, rentalId: string) {
  const driver = await getMe(userId);
  const updated = await prisma.$transaction(async (tx) => {
    await lockRentalForChange(tx, rentalId);
    const rental = await tx.rentalBooking.findFirst({
      where: { id: rentalId, driverId: driver.id }
    });
    if (!rental || !["CONFIRMED", "DRIVER_ASSIGNED"].includes(rental.status)) {
      throw new ApiError(
        409,
        "RENTAL_INVALID_STATUS",
        "Đơn không còn ở trạng thái có thể đi giao xe hoặc đón khách."
      );
    }
    const res = await tx.rentalBooking.update({
      where: { id: rentalId },
      data: { status: "READY_FOR_HANDOVER" },
      include: rentalInclude
    });
    await tx.rentalStatusLog.create({
      data: {
        rentalId,
        fromStatus: rental.status,
        toStatus: "READY_FOR_HANDOVER",
        changedById: userId,
        note: "Tai xe dang den diem giao/don khach"
      }
    });
    return res;
  });
  await notifyRental(rentalId, "rental.status.changed");
  return updated;
}

export async function getEarnings(userId: string) {
  return getDriverWallet(userId);
}
