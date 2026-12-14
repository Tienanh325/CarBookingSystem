import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { storageReference } from "../../integrations/object-storage.service";
import { emitAdmin, notifyRental } from "../../realtime/socket";
import { ApiError } from "../../utils/api-error";
import { resolvePointFromAddress } from "../../utils/geo";
import { activeRentalLockWhere } from "../vehicles/vehicle.service";
import { settleCancelledRentalPayment } from "../wallets/wallet.service";
import { verifyCustomerSelfDriveKyc } from "../kyc/kyc.service";
import {
  applyRentalExtensionTx,
  assertDriverAvailableTx,
  assertVehicleAvailableTx
} from "../rentals/rental.service";

async function ownerProfile(userId: string) {
  const owner = await prisma.ownerProfile.findUnique({
    where: { userId },
    include: { user: true, wallet: true }
  });
  if (!owner) throw new ApiError(404, "OWNER_PROFILE_NOT_FOUND", "Chua co ho so chu xe");
  return owner;
}

export async function getMe(userId: string) {
  return ownerProfile(userId);
}

export async function registerOwner(
  userId: string,
  input: {
    businessName?: string;
    identityNumber: string;
    taxCode?: string;
    taxProfileType: "INDIVIDUAL" | "BUSINESS";
  }
) {
  const created = await prisma.$transaction(async (tx) => {
    const existing = await tx.ownerProfile.findUnique({ where: { userId } });
    if (existing) throw new ApiError(409, "OWNER_PROFILE_EXISTS", "Ho so chu xe da ton tai");
    const role = await tx.role.upsert({
      where: { name: "OWNER" },
      create: { name: "OWNER", label: "Chu xe doi tac" },
      update: {}
    });
    await tx.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      create: { userId, roleId: role.id },
      update: {}
    });
    return tx.ownerProfile.create({
      data: {
        userId,
        ...input,
        wallet: { create: {} }
      }
    });
  });
  emitAdmin();
  return created;
}

export async function updateMe(
  userId: string,
  input: Partial<{
    businessName: string;
    identityNumber: string;
    taxCode: string;
    taxProfileType: "INDIVIDUAL" | "BUSINESS";
  }>
) {
  const owner = await ownerProfile(userId);
  const updated = await prisma.ownerProfile.update({
    where: { id: owner.id },
    data: input
  });
  emitAdmin();
  return updated;
}

export async function listMyVehicles(userId: string) {
  const owner = await ownerProfile(userId);
  return prisma.vehicle.findMany({
    where: { ownerId: owner.id },
    include: {
      vehicleType: true,
      images: { orderBy: { sortOrder: "asc" } },
      documents: { orderBy: { createdAt: "desc" } },
      availabilityBlocks: { where: { endAt: { gt: new Date() } }, orderBy: { startAt: "asc" } }
    },
    orderBy: { createdAt: "desc" }
  });
}

export async function createMyVehicle(userId: string, input: any) {
  const owner = await ownerProfile(userId);
  const { imageUrl, ...data } = input;
  const resolved = resolvePointFromAddress(String(data.pickupAddress ?? ""));
  const created = await prisma.vehicle.create({
    data: {
      ...data,
      pickupLat: data.pickupLat ?? resolved.lat,
      pickupLng: data.pickupLng ?? resolved.lng,
      ownershipType: "PARTNER",
      ownerId: owner.id,
      registrationStatus: "PENDING",
      ...(imageUrl ? { images: { create: { angle: "EXTERIOR", imageUrl, sortOrder: 0 } } } : {})
    },
    include: { vehicleType: true, images: true }
  });
  emitAdmin();
  return created;
}

export async function updateMyVehicle(userId: string, vehicleId: string, input: any) {
  const owner = await ownerProfile(userId);
  const current = await prisma.vehicle.findFirst({ where: { id: vehicleId, ownerId: owner.id } });
  if (!current) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Khong tim thay xe");
  const { imageUrl: _ignored, ...data } = input;
  const resolvedCoords =
    data.pickupAddress && data.pickupLat === undefined && data.pickupLng === undefined
      ? resolvePointFromAddress(String(data.pickupAddress), {
          lat: Number(current.pickupLat),
          lng: Number(current.pickupLng)
        })
      : null;
  return prisma.vehicle.update({
    where: { id: vehicleId },
    data: {
      ...data,
      ...(resolvedCoords ? { pickupLat: resolvedCoords.lat, pickupLng: resolvedCoords.lng } : {})
    },
    include: { vehicleType: true, images: true }
  });
}

export async function deleteMyVehicle(userId: string, vehicleId: string) {
  const owner = await ownerProfile(userId);
  const activeRentals = await prisma.rentalBooking.count({
    where: { vehicleId, ...activeRentalLockWhere() }
  });
  if (activeRentals > 0) {
    throw new ApiError(409, "VEHICLE_HAS_ACTIVE_RENTALS", "Khong the xoa xe dang co don thue hoat dong");
  }
  const deleted = await prisma.vehicle.deleteMany({ where: { id: vehicleId, ownerId: owner.id } });
  if (!deleted.count) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Khong tim thay xe");
  return { deleted: true };
}

export async function addVehicleImage(
  userId: string,
  vehicleId: string,
  input: { angle: string; imageUrl: string; sortOrder: number }
) {
  const owner = await ownerProfile(userId);
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, ownerId: owner.id } });
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Khong tim thay xe");
  return prisma.vehicleImage.create({ data: { vehicleId, ...input } });
}

export async function addVehicleDocument(
  userId: string,
  vehicleId: string,
  input: {
    type: "VEHICLE_REGISTRATION" | "INSPECTION" | "INSURANCE";
    fileUrl?: string;
    fileName?: string;
    expiresAt?: Date;
  }
) {
  const owner = await ownerProfile(userId);
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, ownerId: owner.id } });
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Khong tim thay xe");
  const key = `vehicles/${vehicleId}/${input.type}/${randomUUID()}-${(input.fileName ?? "doc.png").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const created = await prisma.vehicleDocument.create({
    data: {
      vehicleId,
      type: input.type,
      fileUrl: input.fileUrl ?? storageReference(key),
      originalName: input.fileName ?? `${input.type}.png`,
      expiresAt: input.expiresAt,
      status: "PENDING"
    }
  });
  emitAdmin();
  return created;
}

export async function listBlocks(userId: string, vehicleId: string) {
  const owner = await ownerProfile(userId);
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, ownerId: owner.id } });
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Khong tim thay xe");
  return prisma.vehicleAvailabilityBlock.findMany({
    where: { vehicleId },
    orderBy: { startAt: "asc" }
  });
}

export async function createBlock(
  userId: string,
  vehicleId: string,
  input: {
    startAt: Date;
    endAt: Date;
    reason: "MAINTENANCE" | "OWNER_USE" | "REPAIR" | "OTHER";
    note?: string;
  }
) {
  const owner = await ownerProfile(userId);
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, ownerId: owner.id } });
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Khong tim thay xe");
  return prisma.$transaction(
    async (tx) => {
      const lockedVehicle = await tx.vehicle.update({
        where: { id: vehicleId },
        data: { updatedAt: new Date() }
      });
      const bufferMs = lockedVehicle.bufferMinutes * 60_000;
      const conflict = await tx.rentalBooking.findFirst({
        where: {
          vehicleId,
          ...activeRentalLockWhere(),
          pickupAt: { lt: new Date(input.endAt.getTime() + bufferMs) },
          returnAt: { gt: new Date(input.startAt.getTime() - bufferMs) }
        }
      });
      if (conflict) {
        throw new ApiError(
          409,
          "BLOCK_CONFLICTS_WITH_BOOKING",
          `Trung lich don thue ${conflict.bookingCode}`
        );
      }
      return tx.vehicleAvailabilityBlock.create({
        data: { vehicleId, createdById: userId, ...input }
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );
}

export async function deleteBlock(userId: string, vehicleId: string, blockId: string) {
  const owner = await ownerProfile(userId);
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, ownerId: owner.id } });
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Khong tim thay xe");
  const deleted = await prisma.vehicleAvailabilityBlock.deleteMany({
    where: { id: blockId, vehicleId }
  });
  if (!deleted.count) throw new ApiError(404, "BLOCK_NOT_FOUND", "Khong tim thay lich chan");
  return { deleted: true };
}

export async function confirmRental(
  userId: string,
  rentalId: string,
  input: { approve: boolean; reason?: string }
) {
  const owner = await ownerProfile(userId);
  if (owner.verificationStatus !== "APPROVED") {
    throw new ApiError(403, "OWNER_NOT_APPROVED", "Ho so chu xe chua duoc duyet");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const rental = await tx.rentalBooking.findFirst({
      where: { id: rentalId, ownerId: owner.id }
    });
    if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay don thue");
    if (rental.status !== "PENDING_CONFIRMATION") {
      throw new ApiError(409, "RENTAL_INVALID_STATUS", "Don khong o trang thai cho chu xe xac nhan");
    }

    if (input.approve) {
      await tx.rentalBooking.update({
        where: { id: rentalId },
        data: { status: rental.driverId ? "DRIVER_ASSIGNED" : "CONFIRMED", confirmedAt: new Date() }
      });
      await tx.rentalStatusLog.create({
        data: {
          rentalId,
          fromStatus: "PENDING_CONFIRMATION",
          toStatus: rental.driverId ? "DRIVER_ASSIGNED" : "CONFIRMED",
          changedById: userId,
          note: "Chu xe xac nhan don thue"
        }
      });
    } else {
      await tx.rentalBooking.update({
        where: { id: rentalId },
        data: {
          status: "CANCELLED_BY_OWNER",
          cancelledAt: new Date(),
          cancelReason: input.reason ?? "Chu xe tu choi don",
          cancellationFee: 0,
          finalTotal: 0
        }
      });
      await tx.rentalStatusLog.create({
        data: {
          rentalId,
          fromStatus: "PENDING_CONFIRMATION",
          toStatus: "CANCELLED_BY_OWNER",
          changedById: userId,
          note: input.reason ?? "Chu xe tu choi don"
        }
      });
      await tx.promotionUsage.deleteMany({ where: { rentalId } });
      await settleCancelledRentalPayment(tx, rentalId, 0, userId);
    }
    return tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId } });
  });

  await notifyRental(rentalId, "rental.status.changed");
  return updated;
}

export async function reviewExtension(
  userId: string,
  extensionId: string,
  input: { approve: boolean; note?: string }
) {
  const owner = await ownerProfile(userId);
  const updated = await prisma.$transaction(
    async (tx) => {
      const extension = await tx.rentalExtension.findUnique({
        where: { id: extensionId },
        include: { rental: { select: { ownerId: true } } }
      });
      if (!extension || extension.rental.ownerId !== owner.id) {
        throw new ApiError(404, "EXTENSION_NOT_FOUND", "Khong tim thay yeu cau gia han");
      }
      // Claim the pending decision atomically. Any later failure rolls this back.
      const claimed = await tx.rentalExtension.updateMany({
        where: { id: extensionId, status: "PENDING" },
        data: {
          status: input.approve ? "APPROVED" : "REJECTED",
          reviewedById: userId,
          note: input.note ?? extension.note
        }
      });
      if (!claimed.count) {
        throw new ApiError(409, "EXTENSION_ALREADY_REVIEWED", "Yeu cau gia han da duoc xu ly");
      }
      if (input.approve) {
        await tx.rentalBooking.updateMany({
          where: { id: extension.rentalId, ownerId: owner.id },
          data: { updatedAt: new Date() }
        });
        const rental = await tx.rentalBooking.findUniqueOrThrow({
          where: { id: extension.rentalId },
          include: { vehicle: { include: { vehicleType: true } } }
        });
        if (!["IN_RENTAL", "OVERDUE"].includes(rental.status)) {
          throw new ApiError(409, "EXTENSION_INVALID_STATUS", "Chi co the gia han khi dang thue xe");
        }
        if (
          rental.returnAt.getTime() !== extension.previousReturnAt.getTime() ||
          extension.newReturnAt <= rental.returnAt
        ) {
          throw new ApiError(
            409,
            "EXTENSION_STALE",
            "Don thue da thay doi. Vui long gui yeu cau gia han moi"
          );
        }
        if (rental.rentalMode === "SELF_DRIVE" && rental.vehicle) {
          await verifyCustomerSelfDriveKyc(
            rental.customerId,
            rental.vehicle.vehicleType.requiredLicenseClass,
            extension.newReturnAt,
            tx
          );
        }
        if (rental.vehicleId && rental.vehicle) {
          await assertVehicleAvailableTx(
            tx,
            rental.vehicleId,
            rental.returnAt,
            extension.newReturnAt,
            rental.vehicle.bufferMinutes,
            rental.id
          );
        }
        if (rental.driverId) {
          await assertDriverAvailableTx(
            tx,
            rental.driverId,
            rental.returnAt,
            extension.newReturnAt,
            rental.id
          );
        }
        await applyRentalExtensionTx(tx, rental, extension, userId);
      }
      return tx.rentalExtension.findUniqueOrThrow({ where: { id: extensionId } });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );

  await notifyRental(updated.rentalId, "rental.status.changed");
  return updated;
}
