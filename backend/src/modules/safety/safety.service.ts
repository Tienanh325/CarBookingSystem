import { createHash, createHmac, randomBytes } from "node:crypto";
import type { RoleName } from "../../utils/roles";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { createNotification } from "../notifications/notification.service";
import { emitAdmin, emitToRental } from "../../realtime/socket";

const staffRoles: RoleName[] = ["ADMIN"];
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

async function rentalAccess(rentalId: string, userId: string, roles: RoleName[], staff = false) {
  const rental = await prisma.rentalBooking.findUnique({
    where: { id: rentalId },
    include: {
      customer: { select: { id: true, fullName: true, phone: true } },
      owner: { include: { user: { select: { id: true, fullName: true, phone: true } } } },
      driver: { include: { user: { select: { id: true, fullName: true, phone: true } } } },
      vehicle: { include: { vehicleType: true } }
    }
  });
  if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê xe.");
  const participant =
    rental.customerId === userId || rental.owner?.userId === userId || rental.driver?.userId === userId;
  if (!participant && !(staff && roles.some((role) => staffRoles.includes(role)))) {
    throw new ApiError(403, "RENTAL_ACCESS_DENIED", "Bạn không có quyền xem đơn thuê này.");
  }
  return rental;
}

export function listEmergencyContacts(userId: string) {
  return prisma.emergencyContact.findMany({
    where: { userId },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }]
  });
}

export async function createEmergencyContact(
  userId: string,
  input: { name: string; relationship?: string; phone: string; isPrimary: boolean }
) {
  return prisma.$transaction(async (tx) => {
    if (input.isPrimary)
      await tx.emergencyContact.updateMany({ where: { userId }, data: { isPrimary: false } });
    return tx.emergencyContact.create({ data: { userId, ...input } });
  });
}

export async function deleteEmergencyContact(userId: string, id: string) {
  const deleted = await prisma.emergencyContact.deleteMany({ where: { id, userId } });
  if (!deleted.count)
    throw new ApiError(404, "EMERGENCY_CONTACT_NOT_FOUND", "Không tìm thấy liên hệ khẩn cấp.");
  return { deleted: true };
}

export async function createSos(
  userId: string,
  roles: RoleName[],
  input: { rentalId?: string; lat?: number; lng?: number; message?: string }
) {
  if (input.rentalId) await rentalAccess(input.rentalId, userId, roles);
  const alert = await prisma.sosAlert.create({ data: { userId, ...input } });
  const responders = await prisma.user.findMany({
    where: { status: "ACTIVE", roles: { some: { role: { name: { in: staffRoles } } } } },
    select: { id: true }
  });
  await Promise.all(
    responders.map((responder) =>
      createNotification({
        userId: responder.id,
        title: "Cảnh báo SOS mới",
        body: input.message || "Một người dùng vừa kích hoạt SOS.",
        data: { sosId: alert.id, rentalId: input.rentalId ?? null, url: "/admin" },
        push: true
      })
    )
  );
  emitAdmin();
  if (input.rentalId) emitToRental(input.rentalId, "safety.sos.created", alert);
  return alert;
}

export async function listSos(query: {
  status?: "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED";
  page: number;
  limit: number;
}) {
  const where = query.status ? { status: query.status } : {};
  const [items, total] = await Promise.all([
    prisma.sosAlert.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true } },
        rental: true,
        resolvedBy: { select: { id: true, fullName: true } }
      },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.limit,
      take: query.limit
    }),
    prisma.sosAlert.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function updateSosStatus(id: string, status: "ACKNOWLEDGED" | "RESOLVED", actorId: string) {
  const current = await prisma.sosAlert.findUnique({ where: { id } });
  if (!current) throw new ApiError(404, "SOS_NOT_FOUND", "Không tìm thấy cảnh báo khẩn cấp.");
  if (current.status === "RESOLVED")
    throw new ApiError(409, "SOS_ALREADY_RESOLVED", "Cảnh báo này đã được xử lý.");
  const alert = await prisma.sosAlert.update({
    where: { id },
    data: {
      status,
      resolvedById: actorId,
      resolvedAt: status === "RESOLVED" ? new Date() : null
    }
  });
  await createNotification({
    userId: alert.userId,
    title: status === "RESOLVED" ? "SOS đã được xử lý" : "SOS đã được tiếp nhận",
    body:
      status === "RESOLVED"
        ? "Đội hỗ trợ đã kết thúc xử lý cảnh báo."
        : "Đội hỗ trợ đang xử lý cảnh báo của bạn.",
    data: { sosId: id },
    push: true
  });
  emitAdmin();
  return alert;
}

export async function createRentalShare(
  rentalId: string,
  userId: string,
  roles: RoleName[],
  expiresInHours: number
) {
  await rentalAccess(rentalId, userId, roles);
  const token = randomBytes(32).toString("base64url");
  const link = await prisma.rentalShareLink.create({
    data: {
      rentalId,
      createdById: userId,
      tokenHash: hash(token),
      expiresAt: new Date(Date.now() + expiresInHours * 60 * 60_000)
    }
  });
  return { id: link.id, token, expiresAt: link.expiresAt };
}

export async function getSharedRental(token: string) {
  const link = await prisma.rentalShareLink.findUnique({
    where: { tokenHash: hash(token) },
    include: {
      rental: {
        include: {
          driver: { include: { user: { select: { fullName: true } } } },
          vehicle: { include: { vehicleType: true } },
          locationPoints: {
            orderBy: { recordedAt: "desc" },
            take: 1,
            select: { lat: true, lng: true, recordedAt: true }
          }
        }
      }
    }
  });
  if (!link || link.revokedAt || link.expiresAt <= new Date()) {
    throw new ApiError(404, "RENTAL_SHARE_NOT_FOUND", "Liên kết chia sẻ không tồn tại hoặc đã hết hạn.");
  }
  const rental = link.rental;
  const customerCar = rental.customerVehicleInfo as {
    modelName?: string;
    licensePlate?: string;
    segment?: string;
  } | null;
  return {
    rentalId: rental.id,
    bookingCode: rental.bookingCode,
    status: rental.status,
    pickupAddress: rental.pickupAddress,
    returnAddress: rental.returnAddress,
    vehicleType: rental.vehicle?.vehicleType.name ?? customerCar?.segment ?? "Tài xế riêng",
    vehicleName: rental.vehicle
      ? `${rental.vehicle.brand} ${rental.vehicle.model}`
      : (customerCar?.modelName ?? "Xe cá nhân khách hàng"),
    plateNumber: rental.vehicle?.plateNumber ?? customerCar?.licensePlate ?? "—",
    driver: rental.driver ? { fullName: rental.driver.user.fullName } : null,
    latestLocation: rental.locationPoints[0] ?? null,
    updatedAt: rental.updatedAt,
    expiresAt: link.expiresAt
  };
}

export async function listRentalMessages(rentalId: string, userId: string, roles: RoleName[]) {
  await rentalAccess(rentalId, userId, roles, true);
  return prisma.rentalMessage.findMany({
    where: { rentalId },
    include: { sender: { select: { id: true, fullName: true } } },
    orderBy: { createdAt: "asc" },
    take: 200
  });
}

export async function sendRentalMessage(rentalId: string, userId: string, roles: RoleName[], body: string) {
  const rental = await rentalAccess(rentalId, userId, roles, true);
  const message = await prisma.rentalMessage.create({
    data: { rentalId, senderId: userId, body },
    include: { sender: { select: { id: true, fullName: true } } }
  });
  emitToRental(rentalId, "rental.message.created", message);
  const recipients = [rental.customerId, rental.owner?.userId, rental.driver?.userId].filter(
    (id): id is string => Boolean(id && id !== userId)
  );
  await Promise.all(
    [...new Set(recipients)].map((recipient) =>
      createNotification({
        userId: recipient,
        title: `Tin nhắn đơn thuê ${rental.bookingCode}`,
        body,
        data: {
          rentalId,
          url:
            recipient === rental.customerId
              ? "/customer"
              : recipient === rental.owner?.userId
                ? "/owner"
                : "/driver"
        },
        push: true
      })
    )
  );
  return message;
}

function maskedNumber(rentalId: string, userId: string) {
  const digits = createHmac("sha256", env.phoneMaskingSecret)
    .update(`${rentalId}:${userId}`)
    .digest("hex")
    .replace(/[^0-9]/g, "")
    .padEnd(7, "0")
    .slice(0, 7);
  return `1900${digits}`;
}

export async function rentalContact(rentalId: string, userId: string, roles: RoleName[]) {
  const rental = await rentalAccess(rentalId, userId, roles, true);
  if (rental.customerId === userId) {
    const partner = rental.driver?.user ?? rental.owner?.user;
    return {
      displayName: partner?.fullName ?? "Tổng đài GoRent",
      maskedNumber: maskedNumber(rentalId, partner?.id ?? rental.id)
    };
  }
  return {
    displayName: rental.customer.fullName,
    maskedNumber: maskedNumber(rentalId, rental.customerId)
  };
}
