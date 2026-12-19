import { randomBytes } from "node:crypto";
import type { RoleName } from "../../utils/roles";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { createNotification } from "../notifications/notification.service";
import { emitAdmin, emitToUser } from "../../realtime/socket";

const staff = (roles: RoleName[]) => roles.includes("ADMIN");

async function profileIdsFor(userId: string) {
  const [driver, owner] = await Promise.all([
    prisma.driverProfile.findUnique({ where: { userId }, select: { id: true } }),
    prisma.ownerProfile.findUnique({ where: { userId }, select: { id: true } })
  ]);
  return { driverId: driver?.id, ownerId: owner?.id };
}

async function accessibleTicket(id: string, userId: string, roles: RoleName[]) {
  const ticket = await prisma.supportTicket.findUnique({
    where: { id },
    include: {
      customer: { select: { id: true, fullName: true } },
      owner: { include: { user: { select: { id: true, fullName: true } } } },
      driver: { include: { user: { select: { id: true, fullName: true } } } },
      assignedTo: { select: { id: true, fullName: true } },
      messages: {
        include: { sender: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: "asc" }
      }
    }
  });
  if (!ticket) throw new ApiError(404, "TICKET_NOT_FOUND", "Không tìm thấy yêu cầu hỗ trợ.");
  const owns =
    ticket.customerId === userId || ticket.owner?.userId === userId || ticket.driver?.userId === userId;
  if (!owns && !staff(roles))
    throw new ApiError(403, "TICKET_ACCESS_DENIED", "Bạn không có quyền xem yêu cầu hỗ trợ này.");
  return ticket;
}

export async function createTicket(
  userId: string,
  roles: RoleName[],
  input: {
    rentalId?: string;
    subject: string;
    description: string;
    priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  }
) {
  const { driverId, ownerId } = await profileIdsFor(userId);
  if (input.rentalId) {
    const rental = await prisma.rentalBooking.findUnique({
      where: { id: input.rentalId },
      include: { owner: true, driver: true }
    });
    if (
      !rental ||
      (rental.customerId !== userId && rental.owner?.userId !== userId && rental.driver?.userId !== userId)
    ) {
      throw new ApiError(
        403,
        "RENTAL_ACCESS_DENIED",
        "Bạn không có quyền tạo yêu cầu hỗ trợ cho đơn thuê này."
      );
    }
  }
  const ticket = await prisma.supportTicket.create({
    data: {
      ticketNo: `TK-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString("hex").toUpperCase()}`,
      rentalId: input.rentalId,
      customerId: roles.includes("CUSTOMER") ? userId : undefined,
      ownerId: roles.includes("OWNER") ? ownerId : undefined,
      driverId: roles.includes("DRIVER") ? driverId : undefined,
      subject: input.subject,
      description: input.description,
      priority: input.priority,
      messages: { create: { senderId: userId, body: input.description } }
    },
    include: { messages: true }
  });
  emitAdmin();
  return ticket;
}

export async function listOwnTickets(
  userId: string,
  _roles: RoleName[],
  query: { page: number; limit: number }
) {
  const { driverId, ownerId } = await profileIdsFor(userId);
  const where = {
    OR: [{ customerId: userId }, ...(ownerId ? [{ ownerId }] : []), ...(driverId ? [{ driverId }] : [])]
  };
  const [items, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (query.page - 1) * query.limit,
      take: query.limit
    }),
    prisma.supportTicket.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export const getTicket = accessibleTicket;

export async function addTicketMessage(id: string, userId: string, roles: RoleName[], body: string) {
  const ticket = await accessibleTicket(id, userId, roles);
  if (ticket.status === "CLOSED") throw new ApiError(409, "TICKET_CLOSED", "Yêu cầu hỗ trợ này đã đóng.");
  const message = await prisma.ticketMessage.create({
    data: { ticketId: id, senderId: userId, body },
    include: { sender: { select: { id: true, fullName: true } } }
  });
  const recipientIds = [
    ticket.customerId,
    ticket.owner?.userId,
    ticket.driver?.userId,
    ticket.assignedToId
  ].filter((value): value is string => Boolean(value && value !== userId));
  await Promise.all(
    [...new Set(recipientIds)].map((recipient) =>
      createNotification({
        userId: recipient,
        title: `Phản hồi ticket ${ticket.ticketNo}`,
        body,
        data: { ticketId: id },
        push: true
      })
    )
  );
  emitToUser(userId, "support.ticket.updated", { ticketId: id });
  emitAdmin();
  return message;
}

export async function listAllTickets(query: {
  source?: "rating";
  status?: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  page: number;
  limit: number;
}) {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.source === "rating" ? { ticketNo: { startsWith: "DG-" } } : {}),
    ...(query.priority ? { priority: query.priority } : {})
  };
  const [items, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      include: {
        customer: { select: { id: true, fullName: true } },
        owner: { include: { user: { select: { id: true, fullName: true } } } },
        driver: { include: { user: { select: { id: true, fullName: true } } } },
        assignedTo: { select: { id: true, fullName: true } }
      },
      orderBy: [{ priority: "desc" }, { updatedAt: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit
    }),
    prisma.supportTicket.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function updateTicket(
  id: string,
  actorId: string,
  input: {
    status?: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
    priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
    assignedToId?: string | null;
    resolution?: string | null;
  }
) {
  const current = await prisma.supportTicket.findUnique({
    where: { id },
    include: { owner: true, driver: true }
  });
  if (!current) throw new ApiError(404, "TICKET_NOT_FOUND", "Không tìm thấy yêu cầu hỗ trợ.");
  const ticket = await prisma.$transaction(async (tx) => {
    if (current.ticketNo.startsWith("TK-DSP-"))
      throw new ApiError(409, "DISPUTE_MANAGED", "Vui lòng xử lý tại mục Tranh chấp để đối soát tiền cọc.");
    if (current.ticketNo.startsWith("DG-")) {
      const next = input.status ?? current.status;
      const resolution = input.resolution === undefined ? current.resolution : input.resolution;
      if (["RESOLVED", "CLOSED"].includes(next) && (!resolution || resolution.trim().length < 3))
        throw new ApiError(422, "RESOLUTION_REQUIRED", "Hãy nhập kết quả xử lý trước khi đóng phản hồi.");
      if (input.status === "IN_PROGRESS") input.assignedToId = actorId;
    }
    const changed = await tx.supportTicket.updateMany({
      where: { id, updatedAt: current.updatedAt },
      data: input
    });
    if (!changed.count) throw new ApiError(409, "TICKET_CHANGED", "Yêu cầu vừa thay đổi. Vui lòng tải lại.");
    const updated = await tx.supportTicket.findUniqueOrThrow({ where: { id } });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "SUPPORT_TICKET_UPDATED",
        entityType: "SUPPORT_TICKET",
        entityId: id,
        metadata: input
      }
    });
    return updated;
  });
  const ownerId = current.customerId ?? current.owner?.userId ?? current.driver?.userId ?? null;
  if (ownerId) {
    await createNotification({
      userId: ownerId,
      title: `Đã cập nhật yêu cầu ${current.subject}`,
      body: input.status
        ? {
            OPEN: "Đã mở yêu cầu.",
            IN_PROGRESS: "Nhân viên đã tiếp nhận yêu cầu.",
            RESOLVED: "Đã có kết quả xử lý. Vui lòng xem chi tiết yêu cầu.",
            CLOSED: "Yêu cầu đã đóng."
          }[input.status]
        : "Đội hỗ trợ vừa cập nhật yêu cầu.",
      data: { ticketId: id },
      push: true
    });
  }
  if (ownerId)
    emitToUser(ownerId, "support.ticket.updated", { ticketId: id, rentalId: current.rentalId ?? undefined });
  emitAdmin();
  return ticket;
}
