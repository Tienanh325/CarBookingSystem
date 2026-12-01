import type http from "http";
import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { authenticate } from "../modules/auth/auth.service";
import { createStoredNotification } from "../modules/notifications/notification.delivery";
import { connectRedis } from "../config/redis";

let io: Server | undefined;
export async function registerSocketServer(server: http.Server) {
  io = new Server(server, { cors: { origin: env.appOrigins, credentials: true } });
  const pubClient = await connectRedis();
  if (pubClient) {
    const subClient = pubClient.duplicate();
    await subClient.connect();
    io.adapter(createAdapter(pubClient, subClient));
  }
  io.use(async (socket, next) => {
    try {
      socket.data.auth = await authenticate(String(socket.handshake.auth.token ?? ""));
      next();
    } catch {
      next(new Error("AUTH_INVALID_TOKEN"));
    }
  });
  io.on("connection", (socket) => {
    const auth = socket.data.auth as Awaited<ReturnType<typeof authenticate>>;
    socket.join("user:" + auth.userId);
    socket.join("session:" + auth.sessionId);
    if (auth.roles.some((role) => ["ADMIN", "OPERATOR", "SUPPORT"].includes(role))) {
      socket.join("admins");
    }
    const timer = setInterval(async () => {
      try {
        await authenticate(String(socket.handshake.auth.token));
      } catch {
        socket.disconnect(true);
      }
    }, 15000);
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, auth.expiresAt - Date.now()));
    socket.on("disconnect", () => {
      clearInterval(timer);
      clearTimeout(expiry);
    });
    socket.on("join:rental", async (id: unknown, ack?: (result: { success: boolean }) => void) => {
      try {
        const current = await authenticate(String(socket.handshake.auth.token));
        if (typeof id !== "string") throw new Error();
        const rental = await prisma.rentalBooking.findUnique({
          where: { id },
          include: { owner: true, driver: true }
        });
        if (
          !rental ||
          !(
            current.roles.some((r) => ["ADMIN", "OPERATOR", "SUPPORT"].includes(r)) ||
            rental.customerId === current.userId ||
            rental.owner?.userId === current.userId ||
            rental.driver?.userId === current.userId
          )
        ) {
          throw new Error();
        }
        await socket.join("rental:" + id);
        if (typeof ack === "function") ack({ success: true });
      } catch {
        if (typeof ack === "function") ack({ success: false });
      }
    });
    socket.on("leave:rental", (id: string) => {
      if (typeof id === "string") socket.leave("rental:" + id);
    });
  });
  return io;
}

export function emitToUser(id: string, event: string, payload: unknown) {
  io?.to("user:" + id).emit(event, payload);
}

export function emitToRental(id: string, event: string, payload: unknown) {
  io?.to("rental:" + id).emit(event, payload);
}

export function emitAdmin() {
  io?.to("admins").emit("data.changed");
}

export async function notifyRental(id: string, event = "rental.status.changed") {
  const rental = await prisma.rentalBooking.findUnique({
    where: { id },
    include: { owner: true, driver: true, vehicle: true }
  });
  if (!rental) return;
  const payload = { rentalId: id, bookingCode: rental.bookingCode, status: rental.status };
  emitToUser(rental.customerId, event, payload);
  if (rental.owner) emitToUser(rental.owner.userId, event, payload);
  if (rental.driver) emitToUser(rental.driver.userId, event, payload);
  emitToRental(id, event, payload);

  const customerCar = rental.customerVehicleInfo as { modelName?: string } | null;
  const vehicleLabel = rental.vehicle
    ? `${rental.vehicle.brand} ${rental.vehicle.model}`
    : (customerCar?.modelName ?? "chuyến tài xế riêng");

  const notificationCopy: Partial<Record<typeof rental.status, { title: string; body: string }>> = {
    PENDING_PAYMENT: {
      title: `Đơn thuê ${rental.bookingCode} chờ thanh toán`,
      body: `Vui lòng hoàn tất thanh toán để giữ lịch ${vehicleLabel}.`
    },
    PENDING_CONFIRMATION: {
      title: `Đơn thuê ${rental.bookingCode} chờ xác nhận`,
      body: "Đơn thuê đang chờ chủ xe xác nhận."
    },
    CONFIRMED: {
      title: `Đơn thuê ${rental.bookingCode} đã xác nhận`,
      body: "Lịch xe đã được khóa thành công."
    },
    DRIVER_ASSIGNED: {
      title: `Đơn ${rental.bookingCode} đã có tài xế/giao nhận`,
      body: "Tài xế đã được phân công cho đơn thuê của bạn."
    },
    READY_FOR_HANDOVER: {
      title: `Đơn ${rental.bookingCode} sẵn sàng bàn giao`,
      body: "Xe đang được giao tới hoặc sẵn sàng làm thủ tục Check-in."
    },
    IN_RENTAL: {
      title: `Đơn ${rental.bookingCode} đã bắt đầu thuê`,
      body: "Biên bản Check-in đã được xác nhận. Chúc bạn hành trình an toàn."
    },
    OVERDUE: {
      title: `Cảnh báo quá hạn trả xe (${rental.bookingCode})`,
      body: "Đơn thuê đã quá thời gian trả xe dự kiến. Vui lòng trả xe hoặc gửi yêu cầu gia hạn."
    },
    RETURN_INSPECTION: {
      title: `Đơn ${rental.bookingCode} đã lập biên bản trả xe`,
      body: "Vui lòng kiểm tra biên bản Check-out và xác nhận quyết toán."
    },
    DISPUTED: {
      title: `Đơn ${rental.bookingCode} đang khiếu nại phát sinh`,
      body: "Đội ngũ điều hành sẽ kiểm tra và phản hồi tranh chấp sớm nhất."
    },
    COMPLETED: {
      title: `Đơn ${rental.bookingCode} đã hoàn tất`,
      body: "Hóa đơn và quyết toán tiền cọc đã được cập nhật."
    },
    CANCELLED_BY_CUSTOMER: { title: `Đơn ${rental.bookingCode} đã hủy`, body: "Khách hàng đã hủy đơn thuê." },
    CANCELLED_BY_OWNER: {
      title: `Đơn ${rental.bookingCode} đã hủy`,
      body: "Chủ xe đã từ chối/hủy đơn thuê."
    },
    CANCELLED_BY_SYSTEM: {
      title: `Đơn ${rental.bookingCode} đã hủy`,
      body: "Hệ thống/điều hành đã hủy đơn thuê."
    },
    EXPIRED: { title: `Đơn ${rental.bookingCode} hết hạn thanh toán`, body: "Đơn đã hết hạn giữ lịch." }
  };

  const copy = notificationCopy[rental.status];
  if (copy) {
    const targets: { userId: string; url: string }[] = [{ userId: rental.customerId, url: "/customer" }];
    if (rental.owner) targets.push({ userId: rental.owner.userId, url: "/owner" });
    if (rental.driver) targets.push({ userId: rental.driver.userId, url: "/driver" });
    const notifications = await Promise.all(
      targets.map((target) =>
        createStoredNotification({
          userId: target.userId,
          ...copy,
          data: { rentalId: id, url: target.url },
          push: true
        })
      )
    );
    notifications.forEach((n) => emitToUser(n.userId, "notification.created", n));
  }
  emitAdmin();
}

export function revokeSockets(sessionId: string) {
  io?.in("session:" + sessionId).disconnectSockets(true);
}
