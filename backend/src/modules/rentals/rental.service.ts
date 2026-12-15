import { randomBytes } from "node:crypto";
import {
  Prisma,
  type ChargeBeneficiary,
  type ExtraChargeCategory,
  type PaymentMethod,
  type RentalBooking,
  type RentalExtension,
  type RentalStatus
} from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { emitAdmin, notifyRental } from "../../realtime/socket";
import { ApiError } from "../../utils/api-error";
import { resolvePointFromAddress } from "../../utils/geo";
import type { RoleName } from "../../utils/roles";
import { verifyCustomerSelfDriveKyc } from "../kyc/kyc.service";
import { decoratePaymentWithVietQr } from "../payments/payment.service";
import { estimateRentalQuote } from "../pricing/pricing.service";
import { calculateRentalSettlement } from "../pricing/pricing.utils";
import { calculateExtensionPrice } from "../pricing/extension-pricing";
import { activeRentalLockWhere } from "../vehicles/vehicle.service";
import {
  createRentalPayment,
  holdCustomerWallet,
  reconcileCompletedRentalSettlement,
  settleCancelledRentalPayment,
  settleDriverRental,
  settleOwnerRental
} from "../wallets/wallet.service";
import { rentalStartPin, verifyRentalPin } from "./rental-pin";

const contactSelect = { id: true, fullName: true, phone: true, avatarUrl: true } as const;

export const rentalInclude = {
  customer: { select: contactSelect },
  vehicle: {
    include: {
      vehicleType: true,
      images: { orderBy: { sortOrder: "asc" } }
    }
  },
  owner: {
    include: { user: { select: contactSelect } }
  },
  driver: {
    include: {
      user: { select: contactSelect },
      location: true
    }
  },
  payments: { orderBy: { createdAt: "asc" } },
  invoice: true,
  rating: true,
  inspections: {
    include: { photos: true, inspector: { select: contactSelect } },
    orderBy: { createdAt: "asc" }
  },
  extraCharges: { orderBy: { createdAt: "asc" } },
  extensions: { orderBy: { createdAt: "desc" } },
  statusLogs: { orderBy: { createdAt: "asc" } }
} satisfies Prisma.RentalBookingInclude;

type RentalWithPayments = Prisma.RentalBookingGetPayload<{ include: typeof rentalInclude }>;

function decorateRental(rental: RentalWithPayments, includePin = false) {
  return {
    ...rental,
    payments: rental.payments.map(decoratePaymentWithVietQr),
    ...(includePin ? { startPin: rentalStartPin(rental.id) } : {})
  };
}

function generateBookingCode() {
  const day = new Date().toISOString().slice(2, 10).replaceAll("-", "");
  return `GRT-${day}-${randomBytes(2).toString("hex").toUpperCase()}`;
}

export async function assertVehicleAvailableTx(
  tx: Prisma.TransactionClient,
  vehicleId: string,
  pickupAt: Date,
  returnAt: Date,
  bufferMinutes: number,
  excludeRentalId?: string
) {
  await tx.vehicle.update({ where: { id: vehicleId }, data: { updatedAt: new Date() } });

  const bufferMs = bufferMinutes * 60_000;
  const block = await tx.vehicleAvailabilityBlock.findFirst({
    where: {
      vehicleId,
      startAt: { lt: new Date(returnAt.getTime() + bufferMs) },
      endAt: { gt: new Date(pickupAt.getTime() - bufferMs) }
    }
  });
  if (block) {
    throw new ApiError(409, "VEHICLE_BLOCKED", "Xe dang co lich bao duong hoac lich ban trong khung gio nay");
  }

  const conflict = await tx.rentalBooking.findFirst({
    where: {
      vehicleId,
      ...(excludeRentalId ? { id: { not: excludeRentalId } } : {}),
      ...activeRentalLockWhere(),
      pickupAt: { lt: new Date(returnAt.getTime() + bufferMs) },
      returnAt: { gt: new Date(pickupAt.getTime() - bufferMs) }
    },
    select: { id: true, bookingCode: true, pickupAt: true, returnAt: true }
  });
  if (conflict) {
    throw new ApiError(
      409,
      "VEHICLE_SCHEDULE_CONFLICT",
      `Xe da co lich dat (${conflict.bookingCode}) trong khoang thoi gian nay`
    );
  }
}

export async function assertDriverAvailableTx(
  tx: Prisma.TransactionClient,
  driverId: string,
  pickupAt: Date,
  returnAt: Date,
  excludeRentalId?: string
) {
  const driver = await tx.driverProfile.update({
    where: { id: driverId },
    data: { updatedAt: new Date() }
  });
  if (driver.verificationStatus !== "APPROVED") {
    throw new ApiError(422, "DRIVER_NOT_APPROVED", "Tai xe chua duoc duyet");
  }
  const conflict = await tx.rentalBooking.findFirst({
    where: {
      driverId,
      ...(excludeRentalId ? { id: { not: excludeRentalId } } : {}),
      ...activeRentalLockWhere(),
      pickupAt: { lt: returnAt },
      returnAt: { gt: pickupAt }
    },
    select: { id: true, bookingCode: true }
  });
  if (conflict) {
    throw new ApiError(409, "DRIVER_SCHEDULE_CONFLICT", `Tai xe da co lich don (${conflict.bookingCode})`);
  }
}

export async function createRental(
  customerId: string,
  input: {
    vehicleId?: string;
    pickupAt: Date;
    returnAt: Date;
    rentalMode: "SELF_DRIVE" | "WITH_DRIVER" | "DRIVER_ONLY";
    pickupMethod: "SELF_PICKUP" | "DELIVERY";
    deliveryOriginPoint?: { address: string; lat?: number; lng?: number };
    deliveryOriginAddress?: string;
    deliveryPoint?: { address: string; lat?: number; lng?: number };
    deliveryAddress?: string;
    returnPoint?: { address: string; lat?: number; lng?: number };
    returnAddress?: string;
    preferredDriverId?: string;
    privateDriverPackage?: "HOURLY" | "DAILY" | "INTERCITY";
    customerVehicleInfo?: {
      transmission: "AUTO" | "MANUAL";
      modelName: string;
      segment?: string;
      licensePlate: string;
      color?: string;
    };
    driverPreferences?: {
      vipAttire?: boolean;
      nonSmoking?: boolean;
      englishSpeaking?: boolean;
      ndaRequired?: boolean;
      notes?: string;
    };
    promotionCode?: string;
    includeTripInsurance?: boolean;
    paymentMethod: PaymentMethod;
  }
) {
  if (!["CASH", "WALLET", "VIETQR"].includes(input.paymentMethod)) {
    throw new ApiError(422, "PAYMENT_NOT_CONFIGURED", "Phuong thuc thanh toan chua duoc ho tro");
  }
  const normalizedDeliveryPoint =
    input.deliveryPoint ?? (input.deliveryAddress ? { address: input.deliveryAddress } : undefined);
  const normalizedReturnPoint =
    input.returnPoint ?? (input.returnAddress ? { address: input.returnAddress } : undefined);

  if (input.pickupMethod === "DELIVERY" && !normalizedDeliveryPoint?.address) {
    throw new ApiError(422, "DELIVERY_ADDRESS_REQUIRED", "Vui long nhap dia chi giao xe tan noi");
  }
  if (
    input.rentalMode === "DRIVER_ONLY" &&
    (!normalizedDeliveryPoint?.address || !input.customerVehicleInfo)
  ) {
    throw new ApiError(422, "DRIVER_ONLY_DETAILS_REQUIRED", "Vui long nhap diem don va thong tin xe cua ban");
  }

  const created = await prisma.$transaction(
    async (tx) => {
      // Lock before the quote counts usages; a later lock would keep a stale limit check.
      if (input.promotionCode) {
        const locked = await tx.promotion.updateMany({
          where: { code: input.promotionCode.trim().toUpperCase() },
          data: { updatedAt: new Date() }
        });
        if (!locked.count) {
          throw new ApiError(400, "PROMOTION_INVALID", "Ma khuyen mai khong hop le hoac da het han");
        }
      }
      const quote = await estimateRentalQuote(input, customerId, tx);
      const vehicle = quote.vehicle;

      if (input.rentalMode === "SELF_DRIVE" && vehicle) {
        await verifyCustomerSelfDriveKyc(
          customerId,
          vehicle.vehicleType.requiredLicenseClass,
          input.returnAt,
          tx
        );
      }

      if (vehicle) {
        await assertVehicleAvailableTx(tx, vehicle.id, input.pickupAt, input.returnAt, vehicle.bufferMinutes);
      }

      let assignedDriverId: string | undefined;
      if (
        (input.rentalMode === "WITH_DRIVER" || input.rentalMode === "DRIVER_ONLY") &&
        input.preferredDriverId
      ) {
        await assertDriverAvailableTx(tx, input.preferredDriverId, input.pickupAt, input.returnAt);
        assignedDriverId = input.preferredDriverId;
      }

      const initialStatus: RentalStatus =
        input.paymentMethod === "VIETQR"
          ? "PENDING_PAYMENT"
          : vehicle?.ownershipType === "PARTNER"
            ? "PENDING_CONFIRMATION"
            : assignedDriverId
              ? "DRIVER_ASSIGNED"
              : "CONFIRMED";

      const commissionRate =
        vehicle?.ownershipType === "PARTNER"
          ? Number(vehicle.owner?.commissionRate ?? env.platformCommissionRate)
          : 0;

      const defaultLat = Number(vehicle?.pickupLat ?? 10.7769);
      const defaultLng = Number(vehicle?.pickupLng ?? 106.7009);
      const resolvedDeliveryCoords = normalizedDeliveryPoint
        ? resolvePointFromAddress(normalizedDeliveryPoint.address, { lat: defaultLat, lng: defaultLng })
        : { lat: defaultLat, lng: defaultLng };
      const pickupAddr =
        (input.pickupMethod === "DELIVERY" || input.rentalMode === "DRIVER_ONLY") && normalizedDeliveryPoint
          ? {
              address: normalizedDeliveryPoint.address,
              lat: normalizedDeliveryPoint.lat ?? resolvedDeliveryCoords.lat,
              lng: normalizedDeliveryPoint.lng ?? resolvedDeliveryCoords.lng
            }
          : vehicle
            ? {
                address: vehicle.pickupAddress,
                lat: Number(vehicle.pickupLat),
                lng: Number(vehicle.pickupLng)
              }
            : { address: "TP. Hồ Chí Minh", lat: 10.7769, lng: 106.7009 };
      const resolvedReturnCoords = normalizedReturnPoint
        ? resolvePointFromAddress(normalizedReturnPoint.address, { lat: pickupAddr.lat, lng: pickupAddr.lng })
        : { lat: pickupAddr.lat, lng: pickupAddr.lng };
      const returnAddr = normalizedReturnPoint
        ? {
            address: normalizedReturnPoint.address,
            lat: normalizedReturnPoint.lat ?? resolvedReturnCoords.lat,
            lng: normalizedReturnPoint.lng ?? resolvedReturnCoords.lng
          }
        : pickupAddr;

      const booking = await tx.rentalBooking.create({
        data: {
          bookingCode: generateBookingCode(),
          customerId,
          vehicleId: vehicle?.id ?? null,
          ownerId: vehicle?.ownerId ?? null,
          driverId: assignedDriverId,
          rentalMode: input.rentalMode,
          privateDriverPackage:
            input.rentalMode === "DRIVER_ONLY" ? (input.privateDriverPackage ?? "HOURLY") : null,
          customerVehicleInfo:
            input.rentalMode === "DRIVER_ONLY" && input.customerVehicleInfo
              ? (input.customerVehicleInfo as Prisma.InputJsonValue)
              : undefined,
          driverPreferences:
            input.rentalMode === "DRIVER_ONLY" && input.driverPreferences
              ? (input.driverPreferences as Prisma.InputJsonValue)
              : undefined,
          pickupMethod: input.rentalMode === "DRIVER_ONLY" ? "DELIVERY" : input.pickupMethod,
          pickupAddress: pickupAddr.address,
          pickupLat: pickupAddr.lat,
          pickupLng: pickupAddr.lng,
          returnAddress: returnAddr.address,
          returnLat: returnAddr.lat,
          returnLng: returnAddr.lng,
          pickupAt: input.pickupAt,
          returnAt: input.returnAt,
          baseRentalFee: quote.baseRentalFee,
          surchargeAmount: quote.surchargeAmount,
          surchargeBreakdown: quote.surchargeBreakdown,
          driverFee: quote.driverFee,
          deliveryFee: quote.deliveryFee,
          platformServiceFee: quote.platformServiceFee,
          tripInsuranceFee: quote.tripInsuranceFee,
          discountAmount: quote.discountAmount,
          promotionId: quote.promotionId,
          promoPlatformCost: quote.promoPlatformCost,
          promoPartnerCost: quote.promoPartnerCost,
          subtotalBeforeTax: quote.subtotalBeforeTax,
          vatRate: quote.vatRate,
          vatAmount: quote.vatAmount,
          estimatedRentalTotal: quote.estimatedRentalTotal,
          bookingDepositAmount: quote.bookingDepositAmount,
          securityDepositAmount: quote.securityDepositAmount,
          depositHeldAmount: input.paymentMethod === "WALLET" ? quote.securityDepositAmount : 0,
          commissionRate,
          pricingSnapshot: quote.pricingSnapshot,
          taxSnapshot: quote.taxSnapshot,
          fareBreakdown: {
            baseRentalFee: quote.baseRentalFee,
            surchargeAmount: quote.surchargeAmount,
            driverFee: quote.driverFee,
            deliveryFee: quote.deliveryFee,
            platformServiceFee: quote.platformServiceFee,
            tripInsuranceFee: quote.tripInsuranceFee,
            discountAmount: quote.discountAmount,
            subtotalBeforeTax: quote.subtotalBeforeTax,
            vatAmount: quote.vatAmount,
            estimatedRentalTotal: quote.estimatedRentalTotal,
            securityDepositAmount: quote.securityDepositAmount
          },
          paymentMethod: input.paymentMethod,
          status: initialStatus,
          paymentExpiresAt:
            input.paymentMethod === "VIETQR"
              ? new Date(Date.now() + env.rentalPaymentTtlMinutes * 60_000)
              : null,
          confirmedAt:
            initialStatus === "CONFIRMED" || initialStatus === "DRIVER_ASSIGNED" ? new Date() : null,
          statusLogs: {
            create: {
              toStatus: initialStatus,
              changedById: customerId,
              note: input.rentalMode === "DRIVER_ONLY" ? "Tao don thue tai xe rieng" : "Tao don thue xe"
            }
          }
        }
      });

      if (quote.promotionId) {
        await tx.promotionUsage.create({
          data: {
            promotionId: quote.promotionId,
            userId: customerId,
            rentalId: booking.id,
            discount: quote.discountAmount
          }
        });
      }

      await createRentalPayment(tx, {
        userId: customerId,
        rentalId: booking.id,
        rentalComponentAmount: quote.estimatedRentalTotal,
        depositHoldAmount: quote.securityDepositAmount,
        method: input.paymentMethod
      });

      return tx.rentalBooking.findUniqueOrThrow({ where: { id: booking.id }, include: rentalInclude });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );

  await notifyRental(created.id, "rental.created");
  return decorateRental(created, true);
}

type RentalScope = "customer" | "owner" | "driver";

async function ownerFilterFor(userId: string, roles: RoleName[], scope?: RentalScope) {
  const chosen =
    scope ?? (roles.includes("OWNER") ? "owner" : roles.includes("DRIVER") ? "driver" : "customer");
  if (chosen === "owner") {
    if (!roles.includes("OWNER")) throw new ApiError(403, "ROLE_REQUIRED", "Can vai tro chu xe");
    const owner = await prisma.ownerProfile.findUnique({ where: { userId }, select: { id: true } });
    if (!owner) throw new ApiError(404, "OWNER_PROFILE_NOT_FOUND", "Chua co ho so chu xe");
    return { ownerId: owner.id };
  }
  if (chosen === "driver") {
    if (!roles.includes("DRIVER")) throw new ApiError(403, "ROLE_REQUIRED", "Can vai tro tai xe");
    const driver = await prisma.driverProfile.findUnique({ where: { userId }, select: { id: true } });
    if (!driver) throw new ApiError(404, "DRIVER_PROFILE_NOT_FOUND", "Chua co ho so tai xe");
    return { driverId: driver.id };
  }
  return { customerId: userId };
}

export async function rentalHistory(
  userId: string,
  roles: RoleName[],
  query: { page: number; limit: number; as?: RentalScope }
) {
  const where = await ownerFilterFor(userId, roles, query.as);
  return prisma.$transaction(
    async (tx) => {
      const total = await tx.rentalBooking.count({ where });
      const page = Math.min(query.page, Math.max(1, Math.ceil(total / query.limit)));
      const items = await tx.rentalBooking.findMany({
        where,
        include: {
          vehicle: { include: { vehicleType: true, images: { take: 1, orderBy: { sortOrder: "asc" } } } }
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * query.limit,
        take: query.limit
      });
      return { items, total, page, limit: query.limit };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
  );
}

export async function listRentals(userId: string, roles: RoleName[], scope?: RentalScope) {
  const where = await ownerFilterFor(userId, roles, scope);
  const items = await prisma.rentalBooking.findMany({
    where,
    include: rentalInclude,
    orderBy: { createdAt: "desc" },
    take: 100
  });
  return items.map((item) => decorateRental(item, item.customerId === userId));
}

export async function getRentalById(id: string, userId: string, roles: RoleName[]) {
  const rental = await prisma.rentalBooking.findUnique({ where: { id }, include: rentalInclude });
  if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay don thue xe");
  const isStaff = roles.includes("ADMIN");
  const isParticipant =
    rental.customerId === userId || rental.owner?.userId === userId || rental.driver?.userId === userId;
  if (!isStaff && !isParticipant) {
    throw new ApiError(403, "RENTAL_ACCESS_DENIED", "Khong co quyen xem don thue");
  }
  return decorateRental(rental, rental.customerId === userId);
}

export async function submitCheckIn(
  rentalId: string,
  actorUserId: string,
  actorRole: "OWNER" | "DRIVER" | "STAFF",
  input: {
    odometerKm: number;
    fuelLevelPct: number;
    conditionNotes?: string;
    pin?: string;
    photos: { angle: string; fileUrl: string }[];
  }
) {
  const result = await prisma.$transaction(async (tx) => {
    const rental = await tx.rentalBooking.findUnique({
      where: { id: rentalId },
      include: { owner: true, driver: true, vehicle: { include: { vehicleType: true } } }
    });
    if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay don thue xe");
    if (!["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(rental.status)) {
      throw new ApiError(409, "RENTAL_INVALID_STATUS", "Don chua san sang de Check-in");
    }
    if (actorRole === "OWNER" && rental.owner?.userId !== actorUserId) {
      throw new ApiError(403, "RENTAL_ACCESS_DENIED", "Khong phai chu xe cua don nay");
    }
    if (actorRole === "DRIVER" && rental.driver?.userId !== actorUserId) {
      throw new ApiError(403, "RENTAL_ACCESS_DENIED", "Khong phai tai xe duoc gan cho don nay");
    }
    if (input.pin && !verifyRentalPin(rentalId, input.pin)) {
      throw new ApiError(422, "RENTAL_PIN_INVALID", "Ma PIN ban giao xe khong dung");
    }
    if (rental.rentalMode === "SELF_DRIVE" && rental.vehicle) {
      await verifyCustomerSelfDriveKyc(
        rental.customerId,
        rental.vehicle.vehicleType.requiredLicenseClass,
        new Date(Math.max(rental.returnAt.getTime(), Date.now())),
        tx
      );
    }

    const immediateStart = Boolean(input.pin);
    const nextStatus: RentalStatus = immediateStart ? "IN_RENTAL" : "READY_FOR_HANDOVER";

    const existing = await tx.rentalInspection.findUnique({
      where: { rentalId_type: { rentalId, type: "CHECK_IN" } }
    });
    if (existing) {
      await tx.rentalInspectionPhoto.deleteMany({ where: { inspectionId: existing.id } });
      await tx.rentalInspection.update({
        where: { id: existing.id },
        data: {
          inspectorId: actorUserId,
          odometerKm: input.odometerKm,
          fuelLevelPct: input.fuelLevelPct,
          conditionNotes: input.conditionNotes,
          customerConfirmedAt: immediateStart ? new Date() : null,
          photos: { create: input.photos }
        }
      });
    } else {
      await tx.rentalInspection.create({
        data: {
          rentalId,
          type: "CHECK_IN",
          inspectorId: actorUserId,
          odometerKm: input.odometerKm,
          fuelLevelPct: input.fuelLevelPct,
          conditionNotes: input.conditionNotes,
          customerConfirmedAt: immediateStart ? new Date() : null,
          photos: { create: input.photos }
        }
      });
    }

    await tx.rentalBooking.update({
      where: { id: rentalId },
      data: {
        status: nextStatus,
        ...(immediateStart ? { actualStartAt: new Date() } : {})
      }
    });
    if (immediateStart && rental.driverId) {
      await tx.driverProfile.update({
        where: { id: rental.driverId },
        data: { onlineStatus: "BUSY" }
      });
    }
    await tx.rentalStatusLog.create({
      data: {
        rentalId,
        fromStatus: rental.status,
        toStatus: nextStatus,
        changedById: actorUserId,
        note: immediateStart
          ? "Check-in & xac nhan PIN thanh cong"
          : "Da lap bien ban Check-in, cho khach xac nhan"
      }
    });
    return tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId }, include: rentalInclude });
  });

  await notifyRental(rentalId, "rental.inspection.submitted");
  return decorateRental(result, false);
}

export async function customerConfirmCheckIn(rentalId: string, customerId: string, pin?: string) {
  if (pin && !verifyRentalPin(rentalId, pin)) {
    throw new ApiError(422, "RENTAL_PIN_INVALID", "Ma PIN xac nhan khong dung");
  }
  const result = await prisma.$transaction(async (tx) => {
    const rental = await tx.rentalBooking.findFirst({
      where: { id: rentalId, customerId },
      include: {
        inspections: { where: { type: "CHECK_IN" } },
        vehicle: { include: { vehicleType: true } }
      }
    });
    if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay don thue");
    if (rental.status !== "READY_FOR_HANDOVER" || !rental.inspections.length) {
      throw new ApiError(409, "CHECK_IN_NOT_READY", "Chua co bien ban Check-in hop le de xac nhan");
    }
    if (rental.rentalMode === "SELF_DRIVE" && rental.vehicle) {
      await verifyCustomerSelfDriveKyc(
        customerId,
        rental.vehicle.vehicleType.requiredLicenseClass,
        new Date(Math.max(rental.returnAt.getTime(), Date.now())),
        tx
      );
    }
    await tx.rentalInspection.update({
      where: { id: rental.inspections[0].id },
      data: { customerConfirmedAt: new Date() }
    });
    await tx.rentalBooking.update({
      where: { id: rentalId },
      data: { status: "IN_RENTAL", actualStartAt: new Date() }
    });
    if (rental.driverId) {
      await tx.driverProfile.update({
        where: { id: rental.driverId },
        data: { onlineStatus: "BUSY" }
      });
    }
    await tx.rentalStatusLog.create({
      data: {
        rentalId,
        fromStatus: "READY_FOR_HANDOVER",
        toStatus: "IN_RENTAL",
        changedById: customerId,
        note: "Khach hang xac nhan bien ban nhan xe"
      }
    });
    return tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId }, include: rentalInclude });
  });
  await notifyRental(rentalId, "rental.status.changed");
  return decorateRental(result, true);
}

function defaultBeneficiary(
  category: ExtraChargeCategory,
  ownershipType: "PLATFORM" | "PARTNER"
): ChargeBeneficiary {
  if (category === "TOLL_AND_FINE") return ownershipType === "PARTNER" ? "OWNER" : "THIRD_PARTY";
  return ownershipType === "PARTNER" ? "OWNER" : "PLATFORM";
}

export async function submitCheckOut(
  rentalId: string,
  actorUserId: string,
  actorRole: "OWNER" | "DRIVER" | "STAFF",
  input: {
    odometerKm: number;
    fuelLevelPct: number;
    actualReturnAt?: Date;
    conditionNotes?: string;
    photos: { angle: string; fileUrl: string }[];
    extraCharges: {
      category: ExtraChargeCategory;
      description: string;
      quantity: number;
      unitPrice: number;
      taxable?: boolean;
      beneficiary?: ChargeBeneficiary;
      evidenceUrls?: string[];
    }[];
  }
) {
  const actualReturnAt = input.actualReturnAt ?? new Date();
  const result = await prisma.$transaction(async (tx) => {
    const rental = await tx.rentalBooking.findUnique({
      where: { id: rentalId },
      include: {
        owner: true,
        driver: true,
        vehicle: { include: { vehicleType: true } },
        inspections: { where: { type: "CHECK_IN" } }
      }
    });
    if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay don thue xe");
    if (!["IN_RENTAL", "OVERDUE"].includes(rental.status)) {
      throw new ApiError(409, "RENTAL_INVALID_STATUS", "Chi co the Check-out khi don dang thue");
    }
    if (actorRole === "OWNER" && rental.owner?.userId !== actorUserId) {
      throw new ApiError(403, "RENTAL_ACCESS_DENIED", "Khong phai chu xe cua don nay");
    }
    if (actorRole === "DRIVER" && rental.driver?.userId !== actorUserId) {
      throw new ApiError(403, "RENTAL_ACCESS_DENIED", "Khong phai tai xe cua don nay");
    }

    const checkIn = rental.inspections[0];
    if (checkIn && input.odometerKm < checkIn.odometerKm) {
      throw new ApiError(422, "ODOMETER_INVALID", "So ODO tra xe khong the nho hon luc nhan xe");
    }

    const snapshot = (rental.pricingSnapshot ?? {}) as {
      dailyKmLimit?: number | null;
      overageFeePerKm?: number;
      lateFeePerHour?: number;
      lateGraceMinutes?: number;
    };
    const taxSnap = (rental.taxSnapshot ?? {}) as { vatRate?: number };
    const vatRate = Number(taxSnap.vatRate ?? rental.vatRate ?? 0.1);
    const ownerBeneficiary: ChargeBeneficiary =
      rental.vehicle?.ownershipType === "PARTNER"
        ? "OWNER"
        : rental.rentalMode === "DRIVER_ONLY"
          ? "DRIVER"
          : "PLATFORM";

    const proposedCharges: Prisma.RentalExtraChargeCreateManyInput[] = [];
    const billableDays = Math.max(
      1,
      Math.ceil((rental.returnAt.getTime() - rental.pickupAt.getTime()) / (24 * 3_600_000))
    );

    if (rental.vehicle && checkIn && snapshot.dailyKmLimit) {
      const drivenKm = input.odometerKm - checkIn.odometerKm;
      const allowedKm = snapshot.dailyKmLimit * billableDays;
      const overKm = Math.max(0, drivenKm - allowedKm);
      if (overKm > 0) {
        const unitPrice = Number(snapshot.overageFeePerKm ?? rental.vehicle.overageFeePerKm);
        const amount = Math.round(overKm * unitPrice);
        const vatAmount = Math.round(amount - amount / (1 + vatRate));
        proposedCharges.push({
          rentalId,
          category: "OVERAGE_KM",
          description: `Vượt giới hạn ${overKm} km (đã đi ${drivenKm}/${allowedKm} km)`,
          quantity: overKm,
          unitPrice,
          amount,
          taxable: true,
          vatAmount,
          beneficiary: ownerBeneficiary,
          status: "PROPOSED",
          proposedById: actorUserId
        });
      }
    }

    const graceMs = (snapshot.lateGraceMinutes ?? env.lateReturnGraceMinutes) * 60_000;
    const lateMs = actualReturnAt.getTime() - (rental.returnAt.getTime() + graceMs);
    if (lateMs > 0) {
      const lateHours = Math.ceil(lateMs / 3_600_000);
      const unitPrice = Number(snapshot.lateFeePerHour ?? rental.vehicle?.lateFeePerHour ?? 150_000);
      const amount = Math.round(lateHours * unitPrice);
      const vatAmount = Math.round(amount - amount / (1 + vatRate));
      proposedCharges.push({
        rentalId,
        category: "LATE_RETURN",
        description: `Trả xe / kết thúc ca trễ ${lateHours} giờ`,
        quantity: lateHours,
        unitPrice,
        amount,
        taxable: true,
        vatAmount,
        beneficiary: ownerBeneficiary,
        status: "PROPOSED",
        proposedById: actorUserId
      });
    }

    if (rental.vehicle && checkIn && input.fuelLevelPct < checkIn.fuelLevelPct) {
      const missingPct = checkIn.fuelLevelPct - input.fuelLevelPct;
      const fuelPrice = await tx.fuelPrice.findFirst({
        where: { fuelType: rental.vehicle.fuelType, isActive: true }
      });
      const unitPrice = fuelPrice
        ? Number(
            rental.vehicle.vehicleType.category === "MOTORBIKE"
              ? fuelPrice.shortageFeePerPctMotorbike
              : fuelPrice.shortageFeePerPctCar
          )
        : rental.vehicle.vehicleType.category === "MOTORBIKE"
          ? 3000
          : 15000;
      const amount = Math.round(missingPct * unitPrice);
      const vatAmount = Math.round(amount - amount / (1 + vatRate));
      proposedCharges.push({
        rentalId,
        category: "FUEL_SHORTAGE",
        description: `Thiếu ${missingPct}% ${fuelPrice?.label ?? "nhiên liệu/pin"} so với lúc giao`,
        quantity: missingPct,
        unitPrice,
        amount,
        taxable: true,
        vatAmount,
        beneficiary: ownerBeneficiary,
        status: "PROPOSED",
        proposedById: actorUserId
      });
    }

    for (const item of input.extraCharges) {
      const amount = Math.round(item.quantity * item.unitPrice);
      if (amount <= 0) continue;
      const taxable = item.taxable ?? item.category !== "TOLL_AND_FINE";
      const vatAmount = taxable ? Math.round(amount - amount / (1 + vatRate)) : 0;
      proposedCharges.push({
        rentalId,
        category: item.category,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount,
        taxable,
        vatAmount,
        beneficiary:
          item.beneficiary ??
          (rental.vehicle
            ? defaultBeneficiary(item.category, rental.vehicle.ownershipType)
            : item.category === "TOLL_AND_FINE"
              ? "THIRD_PARTY"
              : "DRIVER"),
        status: "PROPOSED",
        evidenceUrls: item.evidenceUrls,
        proposedById: actorUserId
      });
    }

    const existingOut = await tx.rentalInspection.findUnique({
      where: { rentalId_type: { rentalId, type: "CHECK_OUT" } }
    });
    if (existingOut) {
      await tx.rentalInspectionPhoto.deleteMany({ where: { inspectionId: existingOut.id } });
      await tx.rentalInspection.update({
        where: { id: existingOut.id },
        data: {
          inspectorId: actorUserId,
          odometerKm: input.odometerKm,
          fuelLevelPct: input.fuelLevelPct,
          conditionNotes: input.conditionNotes,
          photos: { create: input.photos }
        }
      });
    } else {
      await tx.rentalInspection.create({
        data: {
          rentalId,
          type: "CHECK_OUT",
          inspectorId: actorUserId,
          odometerKm: input.odometerKm,
          fuelLevelPct: input.fuelLevelPct,
          conditionNotes: input.conditionNotes,
          photos: { create: input.photos }
        }
      });
    }

    await tx.rentalExtraCharge.deleteMany({ where: { rentalId, status: "PROPOSED" } });
    if (proposedCharges.length) {
      await tx.rentalExtraCharge.createMany({ data: proposedCharges });
    }

    await tx.rentalBooking.update({
      where: { id: rentalId },
      data: {
        status: "RETURN_INSPECTION",
        actualReturnAt
      }
    });
    await tx.rentalStatusLog.create({
      data: {
        rentalId,
        fromStatus: rental.status,
        toStatus: "RETURN_INSPECTION",
        changedById: actorUserId,
        note: `Lap bien ban Check-out (${proposedCharges.length} khoan phat sinh)`
      }
    });
    return tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId }, include: rentalInclude });
  });

  await notifyRental(rentalId, "rental.inspection.submitted");
  return decorateRental(result, false);
}

export async function finalizeRentalSettlementTx(
  tx: Prisma.TransactionClient,
  rentalId: string,
  actorId: string,
  note: string
) {
  const rental = await tx.rentalBooking.findUniqueOrThrow({
    where: { id: rentalId },
    include: {
      vehicle: true,
      owner: true,
      driver: true,
      extraCharges: true,
      inspections: { where: { type: "CHECK_OUT" } }
    }
  });

  const activeCharges = rental.extraCharges.filter((c) => ["CONFIRMED", "RESOLVED"].includes(c.status));
  const taxSnap = (rental.taxSnapshot ?? {}) as {
    vatRate?: number;
    partnerVatWithholdRate?: number;
    partnerPitWithholdRate?: number;
    partnerVatRuleCode?: string;
    partnerPitRuleCode?: string;
    driverWithholdingRate?: number;
    driverWithholdRuleCode?: string;
  };
  const vatRate = Number(taxSnap.vatRate ?? rental.vatRate ?? 0.1);
  const partnerWithholdingRate =
    Number(taxSnap.partnerVatWithholdRate ?? 0.05) + Number(taxSnap.partnerPitWithholdRate ?? 0.05);
  const driverWithholdingRate = Number(taxSnap.driverWithholdingRate ?? 0.045);

  const settlement = calculateRentalSettlement({
    ownershipType: rental.vehicle?.ownershipType ?? null,
    rentalMode: rental.rentalMode,
    ownerTaxProfileType: rental.owner?.taxProfileType,
    driverEmploymentType: rental.driver?.employmentType,
    baseRentalFee: Number(rental.baseRentalFee),
    surchargeAmount: Number(rental.surchargeAmount),
    driverFee: Number(rental.driverFee),
    deliveryFee: Number(rental.deliveryFee),
    platformServiceFee: Number(rental.platformServiceFee),
    tripInsuranceFee: Number(rental.tripInsuranceFee),
    promoPlatformCost: Number(rental.promoPlatformCost),
    promoPartnerCost: Number(rental.promoPartnerCost),
    estimatedRentalTotal: Number(rental.estimatedRentalTotal),
    depositHeldAmount: Number(rental.depositHeldAmount),
    commissionRate: Number(rental.commissionRate),
    driverCommissionRate: env.driverCommissionRate,
    vatRate,
    partnerWithholdingRate,
    driverWithholdingRate,
    extraCharges: activeCharges.map((c) => ({
      amount: Number(c.amount),
      taxable: c.taxable,
      vatAmount: Number(c.vatAmount),
      beneficiary: c.beneficiary
    }))
  });

  await reconcileCompletedRentalSettlement(tx, {
    rentalId,
    customerId: rental.customerId,
    finalTotal: settlement.finalTotal,
    depositRefundedAmount: settlement.depositRefundedAmount,
    actorId
  });

  if (rental.vehicle?.ownershipType === "PARTNER" && rental.ownerId && rental.owner) {
    const ownerBase =
      Math.max(
        0,
        Number(rental.baseRentalFee) + Number(rental.surchargeAmount) - Number(rental.promoPartnerCost)
      ) +
      Number(rental.deliveryFee) +
      activeCharges
        .filter((c) => c.taxable && c.beneficiary === "OWNER")
        .reduce((s, c) => s + Number(c.amount), 0);
    const passthrough = activeCharges
      .filter((c) => !c.taxable && c.beneficiary === "OWNER")
      .reduce((s, c) => s + Number(c.amount), 0);
    const ownerCommission = Math.round(
      (ownerBase - Number(rental.deliveryFee)) * Number(rental.commissionRate)
    );
    const taxableBase = Math.max(0, ownerBase - ownerCommission);

    await settleOwnerRental(tx, {
      rentalId,
      ownerId: rental.ownerId,
      ownerUserId: rental.owner.userId,
      grossAmount: ownerBase,
      commissionAmount: ownerCommission,
      withholdingTaxAmount: settlement.ownerTaxWithheld,
      taxableBase,
      taxRate: rental.owner.taxProfileType === "BUSINESS" ? 0 : partnerWithholdingRate,
      taxRuleCode: `${taxSnap.partnerVatRuleCode ?? "PARTNER_VAT"}+${taxSnap.partnerPitRuleCode ?? "PARTNER_PIT"}`,
      passthroughAmount: passthrough,
      paymentMethod: rental.paymentMethod,
      actorId
    });
    await tx.ownerProfile.update({
      where: { id: rental.ownerId },
      data: { totalRentals: { increment: 1 } }
    });
  }

  if (
    (rental.rentalMode === "WITH_DRIVER" || rental.rentalMode === "DRIVER_ONLY") &&
    rental.driverId &&
    rental.driver
  ) {
    const driverGross =
      Number(rental.driverFee) +
      activeCharges
        .filter((c) => c.taxable && c.beneficiary === "DRIVER")
        .reduce((s, c) => s + Number(c.amount), 0);
    const driverCommission = Math.round(driverGross * env.driverCommissionRate);
    await settleDriverRental(tx, {
      rentalId,
      driverId: rental.driverId,
      driverUserId: rental.driver.userId,
      grossAmount: driverGross,
      commissionAmount: driverCommission,
      withholdingTaxAmount: settlement.driverTaxWithheld,
      taxRate: rental.driver.employmentType === "COMPANY_STAFF" ? 0 : driverWithholdingRate,
      taxRuleCode: taxSnap.driverWithholdRuleCode ?? "DRIVER_WITHHOLD_FREELANCE",
      paymentMethod: rental.paymentMethod,
      actorId
    });
    await tx.driverProfile.update({
      where: { id: rental.driverId },
      data: { totalRentals: { increment: 1 }, onlineStatus: "ONLINE" }
    });
  } else if (rental.driverId) {
    await tx.driverProfile.update({
      where: { id: rental.driverId },
      data: { onlineStatus: "ONLINE" }
    });
  }

  if (Number(rental.promoPlatformCost) > 0) {
    await tx.operatingExpense.create({
      data: {
        rentalId,
        vehicleId: rental.vehicle?.ownershipType === "PLATFORM" ? rental.vehicleId : null,
        category: "PROMO_SUBSIDY",
        amount: Number(rental.promoPlatformCost),
        description: `Chi phí trợ giá khuyến mãi đơn ${rental.bookingCode}`,
        recordedById: actorId
      }
    });
  }

  const completedAt = new Date();
  const prevStatus = rental.status;
  await tx.rentalBooking.update({
    where: { id: rentalId },
    data: {
      status: "COMPLETED",
      completedAt,
      extraChargesTotal: settlement.extraChargesTotal,
      extraTaxableTotal: settlement.extraTaxableTotal,
      extraVatAmount: settlement.extraVatAmount,
      extraPassthroughTotal: settlement.extraPassthroughTotal,
      finalTotal: settlement.finalTotal,
      depositDeductedAmount: settlement.depositDeductedAmount,
      depositRefundedAmount: settlement.depositRefundedAmount,
      platformCommissionAmount: settlement.platformCommissionAmount,
      platformGrossRevenue: settlement.platformGrossRevenue,
      platformNetRevenue: settlement.platformNetRevenue,
      partnerNetAmount: settlement.partnerNetAmount,
      driverNetAmount: settlement.driverNetAmount,
      withholdingTaxAmount: settlement.withholdingTaxAmount,
      fareBreakdown: {
        ...(rental.fareBreakdown as Record<string, unknown> | null),
        ...settlement
      }
    }
  });
  if (rental.vehicleId) {
    await tx.vehicle.update({
      where: { id: rental.vehicleId },
      data: { totalRentals: { increment: 1 } }
    });
  }
  if (rental.inspections[0]) {
    await tx.rentalInspection.update({
      where: { id: rental.inspections[0].id },
      data: { customerConfirmedAt: completedAt }
    });
  }
  await tx.rentalStatusLog.create({
    data: { rentalId, fromStatus: prevStatus, toStatus: "COMPLETED", changedById: actorId, note }
  });

  const day = completedAt.toISOString().slice(0, 10).replaceAll("-", "");
  await tx.invoice.upsert({
    where: { rentalId },
    create: {
      invoiceNumber: `GRT${day}-${rentalId.slice(0, 8).toUpperCase()}`,
      rentalId,
      customerId: rental.customerId,
      subtotalBeforeTax: rental.subtotalBeforeTax,
      surchargeAmount: rental.surchargeAmount,
      driverFee: rental.driverFee,
      deliveryFee: rental.deliveryFee,
      extraTaxableAmount: settlement.extraTaxableTotal,
      extraPassthroughAmount: settlement.extraPassthroughTotal,
      discountAmount: rental.discountAmount,
      vatRate,
      vatAmount: Number(rental.vatAmount) + settlement.extraVatAmount,
      depositHeld: rental.depositHeldAmount,
      depositDeducted: settlement.depositDeductedAmount,
      depositRefunded: settlement.depositRefundedAmount,
      total: settlement.finalTotal,
      fareBreakdown: settlement
    },
    update: {
      extraTaxableAmount: settlement.extraTaxableTotal,
      extraPassthroughAmount: settlement.extraPassthroughTotal,
      vatAmount: Number(rental.vatAmount) + settlement.extraVatAmount,
      depositDeducted: settlement.depositDeductedAmount,
      depositRefunded: settlement.depositRefundedAmount,
      total: settlement.finalTotal,
      fareBreakdown: settlement
    }
  });

  return tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId }, include: rentalInclude });
}

export async function customerConfirmReturn(rentalId: string, customerId: string) {
  const settled = await prisma.$transaction(
    async (tx) => {
      const rental = await tx.rentalBooking.findFirst({ where: { id: rentalId, customerId } });
      if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay don thue");
      if (rental.status !== "RETURN_INSPECTION") {
        throw new ApiError(409, "RENTAL_INVALID_STATUS", "Don chua o trang thai cho xac nhan tra xe");
      }
      await tx.rentalExtraCharge.updateMany({
        where: { rentalId, status: "PROPOSED" },
        data: { status: "CONFIRMED" }
      });
      return finalizeRentalSettlementTx(tx, rentalId, customerId, "Khach xac nhan tra xe & quyet toan");
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
  await notifyRental(rentalId, "rental.status.changed");
  return decorateRental(settled, true);
}

export async function customerDisputeReturn(
  rentalId: string,
  customerId: string,
  input: { reason: string; chargeIds?: string[] }
) {
  const updated = await prisma.$transaction(async (tx) => {
    const rental = await tx.rentalBooking.findFirst({ where: { id: rentalId, customerId } });
    if (!rental || rental.status !== "RETURN_INSPECTION") {
      throw new ApiError(
        409,
        "RENTAL_INVALID_STATUS",
        "Chi co the khieu nai khi don dang cho xac nhan tra xe"
      );
    }
    await tx.rentalExtraCharge.updateMany({
      where: {
        rentalId,
        status: "PROPOSED",
        ...(input.chargeIds?.length ? { id: { in: input.chargeIds } } : {})
      },
      data: { status: "DISPUTED" }
    });
    await tx.rentalBooking.update({ where: { id: rentalId }, data: { status: "DISPUTED" } });
    await tx.rentalStatusLog.create({
      data: {
        rentalId,
        fromStatus: "RETURN_INSPECTION",
        toStatus: "DISPUTED",
        changedById: customerId,
        note: input.reason
      }
    });
    await tx.supportTicket.create({
      data: {
        ticketNo: `TK-DSP-${randomBytes(3).toString("hex").toUpperCase()}`,
        rentalId,
        customerId,
        ownerId: rental.ownerId,
        subject: `Tranh chấp chi phí Check-out đơn ${rental.bookingCode}`,
        description: input.reason,
        priority: "HIGH"
      }
    });
    return tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId }, include: rentalInclude });
  });
  await notifyRental(rentalId, "rental.dispute.opened");
  emitAdmin();
  return decorateRental(updated, true);
}

export async function applyRentalExtensionTx(
  tx: Prisma.TransactionClient,
  rental: RentalBooking,
  extension: RentalExtension,
  actorId: string
) {
  const changed = await tx.rentalBooking.updateMany({
    where: {
      id: rental.id,
      status: { in: ["IN_RENTAL", "OVERDUE"] },
      returnAt: extension.previousReturnAt
    },
    data: {
      returnAt: extension.newReturnAt,
      baseRentalFee: { increment: extension.additionalBaseFee },
      surchargeAmount: { increment: extension.surchargeAmount },
      driverFee: { increment: extension.driverFee },
      vatAmount: { increment: extension.vatAmount },
      subtotalBeforeTax: { increment: Number(extension.totalAmount) - Number(extension.vatAmount) },
      estimatedRentalTotal: { increment: extension.totalAmount },
      status: "IN_RENTAL"
    }
  });
  if (!changed.count) {
    throw new ApiError(409, "EXTENSION_STALE", "Don thue da thay doi. Vui long gui yeu cau gia han moi");
  }
  if (rental.paymentMethod === "WALLET") {
    const amount = Number(extension.totalAmount);
    await holdCustomerWallet(tx, {
      userId: rental.customerId,
      rentalId: rental.id,
      amount,
      description: `Hold extension fee ${extension.id} for ${rental.bookingCode}`
    });
    await tx.payment.create({
      data: {
        rentalId: rental.id,
        customerId: rental.customerId,
        purpose: "EXTENSION",
        amount,
        rentalComponentAmount: amount,
        authorizedAmount: amount,
        method: "WALLET",
        provider: "GORENT_WALLET",
        status: "AUTHORIZED"
      }
    });
  }
  await tx.rentalStatusLog.create({
    data: {
      rentalId: rental.id,
      fromStatus: rental.status,
      toStatus: "IN_RENTAL",
      changedById: actorId,
      note: `Gia han ${extension.id} den ${extension.newReturnAt.toISOString()}`
    }
  });
}

export async function quoteExtension(rentalId: string, customerId: string, newReturnAt: Date) {
  const rental = await prisma.rentalBooking.findFirst({ where: { id: rentalId, customerId } });
  if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay don thue");
  if (!["IN_RENTAL", "OVERDUE"].includes(rental.status)) {
    throw new ApiError(409, "EXTENSION_INVALID_STATUS", "Chi co the gia han khi dang thue xe");
  }
  if (newReturnAt <= rental.returnAt)
    throw new ApiError(422, "EXTENSION_TIME_INVALID", "Thoi gian gia han phai sau thoi gian tra cu");
  return {
    rentalId,
    newReturnAt,
    ...calculateExtensionPrice({
      pricingSnapshot: rental.pricingSnapshot,
      taxSnapshot: rental.taxSnapshot,
      rentalMode: rental.rentalMode,
      previousReturnAt: rental.returnAt,
      newReturnAt
    })
  };
}

export async function requestExtension(
  rentalId: string,
  customerId: string,
  input: { newReturnAt: Date; note?: string }
) {
  const updated = await prisma.$transaction(
    async (tx) => {
      // Serialize requests for the same rental before reading its current return time.
      const locked = await tx.rentalBooking.updateMany({
        where: { id: rentalId, customerId },
        data: { updatedAt: new Date() }
      });
      if (!locked.count) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay don thue");
      const rental = await tx.rentalBooking.findFirst({
        where: { id: rentalId, customerId },
        include: { vehicle: { include: { vehicleType: true } } }
      });
      if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay don thue");
      if (!["IN_RENTAL", "OVERDUE"].includes(rental.status)) {
        throw new ApiError(409, "EXTENSION_INVALID_STATUS", "Chi co the gia han khi dang thue xe");
      }
      if (input.newReturnAt <= rental.returnAt) {
        throw new ApiError(422, "EXTENSION_TIME_INVALID", "Thoi gian gia han phai sau thoi gian tra cu");
      }

      const pending = await tx.rentalExtension.findFirst({ where: { rentalId, status: "PENDING" } });
      if (pending) {
        if (
          pending.previousReturnAt.getTime() === rental.returnAt.getTime() &&
          pending.newReturnAt.getTime() === input.newReturnAt.getTime()
        )
          return pending;
        throw new ApiError(409, "EXTENSION_PENDING", "Don thue dang co yeu cau gia han cho xu ly");
      }
      if (rental.rentalMode === "SELF_DRIVE" && rental.vehicle) {
        await verifyCustomerSelfDriveKyc(
          customerId,
          rental.vehicle.vehicleType.requiredLicenseClass,
          input.newReturnAt,
          tx
        );
      }

      if (rental.vehicleId && rental.vehicle) {
        await assertVehicleAvailableTx(
          tx,
          rental.vehicleId,
          rental.returnAt,
          input.newReturnAt,
          rental.vehicle.bufferMinutes,
          rental.id
        );
      }
      if (rental.driverId) {
        await assertDriverAvailableTx(tx, rental.driverId, rental.returnAt, input.newReturnAt, rental.id);
      }

      const price = calculateExtensionPrice({
        pricingSnapshot: rental.pricingSnapshot,
        taxSnapshot: rental.taxSnapshot,
        rentalMode: rental.rentalMode,
        previousReturnAt: rental.returnAt,
        newReturnAt: input.newReturnAt
      });

      const autoApprove = !rental.vehicle || rental.vehicle.ownershipType === "PLATFORM";

      const ext = await tx.rentalExtension.create({
        data: {
          rentalId,
          previousReturnAt: rental.returnAt,
          newReturnAt: input.newReturnAt,
          ...price,
          status: autoApprove ? "APPROVED" : "PENDING",
          requestedById: customerId,
          note: input.note
        }
      });

      if (autoApprove) {
        await applyRentalExtensionTx(tx, rental, ext, customerId);
      }

      return ext;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );

  await notifyRental(rentalId, "rental.status.changed");
  return updated;
}

function cancellationFeeAmount(rental: {
  pickupAt: Date;
  bookingDepositAmount: Prisma.Decimal;
  estimatedRentalTotal: Prisma.Decimal;
  status: RentalStatus;
}) {
  if (rental.status === "PENDING_PAYMENT") return 0;
  const hoursBeforePickup = (rental.pickupAt.getTime() - Date.now()) / 3_600_000;
  if (hoursBeforePickup >= 48) return 0;
  const deposit =
    Number(rental.bookingDepositAmount) || Math.round(Number(rental.estimatedRentalTotal) * 0.3);
  if (hoursBeforePickup >= 24) return Math.round(deposit * 0.3);
  return Math.round(deposit);
}

export async function cancelRentalByCustomer(rentalId: string, customerId: string, reason: string) {
  const cancelled = await prisma.$transaction(async (tx) => {
    const rental = await tx.rentalBooking.findFirst({ where: { id: rentalId, customerId } });
    if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Khong tim thay don thue");
    const cancellable: RentalStatus[] = [
      "PENDING_PAYMENT",
      "PENDING_CONFIRMATION",
      "CONFIRMED",
      "DRIVER_ASSIGNED",
      "READY_FOR_HANDOVER"
    ];
    if (!cancellable.includes(rental.status)) {
      throw new ApiError(409, "RENTAL_INVALID_STATUS", "Khong the huy don o trang thai hien tai");
    }

    const cancellationFee = cancellationFeeAmount(rental);
    await tx.rentalBooking.update({
      where: { id: rentalId },
      data: {
        status: "CANCELLED_BY_CUSTOMER",
        cancelledAt: new Date(),
        cancelReason: reason,
        cancellationFee,
        finalTotal: cancellationFee,
        depositRefundedAmount: Number(rental.depositHeldAmount)
      }
    });
    if (rental.driverId) {
      await tx.driverProfile.update({ where: { id: rental.driverId }, data: { onlineStatus: "ONLINE" } });
    }
    await tx.rentalStatusLog.create({
      data: {
        rentalId,
        fromStatus: rental.status,
        toStatus: "CANCELLED_BY_CUSTOMER",
        changedById: customerId,
        note: reason
      }
    });
    await tx.promotionUsage.deleteMany({ where: { rentalId } });
    await settleCancelledRentalPayment(tx, rentalId, cancellationFee, customerId);
    return tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId }, include: rentalInclude });
  });

  await notifyRental(rentalId, "rental.status.changed");
  return decorateRental(cancelled, true);
}

export async function getRentalInvoice(rentalId: string, userId: string, roles: RoleName[]) {
  await getRentalById(rentalId, userId, roles);
  const invoice = await prisma.invoice.findUnique({ where: { rentalId } });
  if (!invoice) throw new ApiError(404, "INVOICE_NOT_FOUND", "Don thue chua co hoa don");
  return invoice;
}

export async function rateRental(
  rentalId: string,
  customerId: string,
  input: { vehicleScore: number; serviceScore: number; comment?: string }
) {
  const rental = await prisma.rentalBooking.findFirst({
    where: { id: rentalId, customerId, status: "COMPLETED" },
    include: { owner: true, driver: true }
  });
  if (!rental) throw new ApiError(409, "RENTAL_NOT_COMPLETED", "Chi danh gia don thue da hoan thanh");
  const targetUserId = rental.driver?.userId ?? rental.owner?.userId ?? null;

  return prisma.$transaction(async (tx) => {
    const rating = await tx.rating.create({
      data: {
        rentalId,
        vehicleId: rental.vehicleId ?? null,
        fromUserId: customerId,
        toUserId: targetUserId,
        vehicleScore: input.vehicleScore,
        serviceScore: input.serviceScore,
        comment: input.comment
      }
    });
    if (rental.vehicleId) {
      const vehicleAgg = await tx.rating.aggregate({
        where: { vehicleId: rental.vehicleId },
        _avg: { vehicleScore: true }
      });
      await tx.vehicle.update({
        where: { id: rental.vehicleId },
        data: { ratingAvg: vehicleAgg._avg.vehicleScore ?? 5 }
      });
    }
    if (rental.ownerId && rental.owner) {
      const ownerAgg = await tx.rating.aggregate({
        where: { toUserId: rental.owner.userId },
        _avg: { serviceScore: true }
      });
      await tx.ownerProfile.update({
        where: { id: rental.ownerId },
        data: { ratingAvg: ownerAgg._avg.serviceScore ?? 5 }
      });
    }
    if (rental.driverId && rental.driver) {
      const driverAgg = await tx.rating.aggregate({
        where: { toUserId: rental.driver.userId },
        _avg: { serviceScore: true }
      });
      await tx.driverProfile.update({
        where: { id: rental.driverId },
        data: { ratingAvg: driverAgg._avg.serviceScore ?? 5 }
      });
    }
    return rating;
  });
}
