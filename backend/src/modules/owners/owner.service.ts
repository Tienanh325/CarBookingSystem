import { issueConfirmedContractTx } from "../rentals/rental-documents.service";
import { lockRentalForChange } from "../rentals/rental-lock";
import { saveVehicleBlock, removeVehicleBlock } from "../scheduling/vehicle-blocks.service";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { uploadEvidence, verifyEvidence } from "../../integrations/evidence";
import type { z } from "zod";
import type { addVehicleDocumentSchema, addVehicleImageSchema } from "./owner.schemas";
import { emitAdmin, notifyRental } from "../../realtime/socket";
import { ApiError } from "../../utils/api-error";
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
  const vehicles = await prisma.vehicle.findMany({
    where: { ownerId: owner.id },
    include: {
      vehicleType: true,
      images: { orderBy: { sortOrder: "asc" } },
      documents: { orderBy: { createdAt: "desc" } },
      availabilityBlocks: { where: { endAt: { gt: new Date() } }, orderBy: { startAt: "asc" } }
    },
    orderBy: { createdAt: "desc" }
  });
  const rejected = vehicles.filter((v) => v.registrationStatus === "REJECTED").map((v) => v.id);
  const reviews = rejected.length
    ? await prisma.auditLog.findMany({
        where: { entityType: "VEHICLE", entityId: { in: rejected }, action: "VEHICLE_REVIEW" },
        orderBy: { createdAt: "desc" },
        select: { entityId: true, metadata: true }
      })
    : [];
  return vehicles.map((vehicle) => ({
    ...vehicle,
    vehicleRejectionReason:
      (reviews.find((a) => a.entityId === vehicle.id)?.metadata as { reason?: string } | undefined)?.reason ??
      null
  }));
}

export async function createMyVehicle(userId: string, input: any) {
  const owner = await ownerProfile(userId);
  const { imageUrl: _ignored, ...data } = input;
  const created = await prisma.vehicle.create({
    data: {
      ...data,
      ownershipType: "PARTNER",
      ownerId: owner.id,
      registrationStatus: "PENDING"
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
  return prisma.vehicle.update({
    where: { id: vehicleId },
    data,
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

async function ownedVehicle(userId: string, vehicleId: string) {
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, owner: { userId } } });
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Không tìm thấy xe thuộc quyền quản lý.");
  return vehicle;
}
const vehicleScope = (id: string, user: string, kind: string) => "vehicles/" + id + "/" + user + "/" + kind;
export async function uploadVehicleFile(user: string, id: string, kind: string, data: Buffer, mime: string) {
  await ownedVehicle(user, id);
  if (!["IMAGE", "VEHICLE_REGISTRATION", "INSPECTION", "INSURANCE"].includes(kind))
    throw new ApiError(422, "INVALID_KIND", "Loại hồ sơ không hợp lệ.");
  return uploadEvidence(vehicleScope(id, user, kind), data, mime, kind !== "IMAGE");
}
export async function addVehicleImage(
  userId: string,
  vehicleId: string,
  input: z.infer<typeof addVehicleImageSchema>
) {
  await ownedVehicle(userId, vehicleId);
  const { objectKey } = verifyEvidence(vehicleScope(vehicleId, userId, "IMAGE"), input.upload);
  const id = randomUUID();
  const image = await prisma.$transaction(async (tx) => {
    await tx.vehicle.updateMany({
      where: { id: vehicleId, registrationStatus: "REJECTED" },
      data: { registrationStatus: "PENDING" }
    });
    return tx.vehicleImage.create({
      data: {
        id,
        vehicleId,
        objectKey,
        imageUrl: "/api/vehicles/images/" + id,
        angle: input.angle,
        sortOrder: input.sortOrder
      }
    });
  });
  emitAdmin();
  return image;
}
export async function addVehicleDocument(
  userId: string,
  vehicleId: string,
  input: z.infer<typeof addVehicleDocumentSchema>
) {
  await ownedVehicle(userId, vehicleId);
  const file = verifyEvidence(vehicleScope(vehicleId, userId, input.type), input.upload, true);
  const created = await prisma.$transaction(async (tx) => {
    await tx.vehicle.updateMany({
      where: { id: vehicleId, registrationStatus: "REJECTED" },
      data: { registrationStatus: "PENDING" }
    });
    const prior = await tx.vehicleDocument.findFirst({
      where: { vehicleId, type: input.type },
      orderBy: { createdAt: "desc" }
    });
    if (prior?.status === "PENDING" && prior.objectKey && (!prior.expiresAt || prior.expiresAt > new Date()))
      throw new ApiError(409, "DOCUMENT_PENDING", "Giấy tờ này đang chờ duyệt.");
    return tx.vehicleDocument.create({
      data: {
        vehicleId,
        type: input.type,
        ...file,
        originalName: input.fileName,
        expiresAt: input.expiresAt,
        status: "PENDING"
      }
    });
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
  return saveVehicleBlock(userId, vehicleId, input, { ownerId: owner.id });
}

export async function deleteBlock(userId: string, vehicleId: string, blockId: string) {
  const owner = await ownerProfile(userId);
  return removeVehicleBlock(userId, vehicleId, blockId, owner.id);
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
    await lockRentalForChange(tx, rentalId);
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
      await issueConfirmedContractTx(tx, rentalId);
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
