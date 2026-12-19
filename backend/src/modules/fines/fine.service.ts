import { queueRentalPdfs } from "../rentals/rental-pdf-queue";
import { Prisma, type TrafficFine } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { verifyEvidence } from "../../integrations/evidence";
import { emitAdmin, emitToUser } from "../../realtime/socket";
import { deliverStoredNotification } from "../notifications/notification.delivery";
import {
  assertTransition,
  identifyVehicle,
  normalize,
  noticeKey,
  type Command,
  type Notice,
  type Stage
} from "./fine-policy";

type Tx = Prisma.TransactionClient;
const tripSelect = {
  id: true,
  bookingCode: true,
  status: true,
  rentalMode: true,
  actualStartAt: true,
  actualReturnAt: true,
  customerId: true,
  ownerId: true,
  owner: { select: { userId: true } },
  driver: { select: { userId: true } },
  vehicle: { select: { id: true, plateNumber: true } },
  legs: {
    orderBy: { sequence: "asc" },
    select: { vehicleId: true, vehicleLabel: true, sequence: true, startAt: true, endAt: true }
  },
  extraCharges: {
    where: { category: "TOLL_AND_FINE", status: { in: ["RESOLVED", "CONFIRMED"] } },
    select: { description: true, amount: true }
  }
} satisfies Prisma.RentalBookingSelect;
type Trip = Prisma.RentalBookingGetPayload<{ select: typeof tripSelect }>;
export function deny(): never {
  throw new ApiError(403, "FINE_ACCESS", "Bạn không có quyền thực hiện thao tác này trên hồ sơ phạt nguội.");
}
export async function rights(userId: string) {
  const rows = await prisma.rolePermission.findMany({
    where: {
      role: { users: { some: { userId } } },
      permission: { key: { in: ["rentals.manage", "finance.manage"] } }
    },
    select: { permission: { select: { key: true } } }
  });
  return {
    manage: rows.some((p) => p.permission.key === "rentals.manage"),
    finance: rows.some((p) => p.permission.key === "finance.manage")
  };
}
export async function tripInfo(
  db: Pick<typeof prisma, "rentalBooking">,
  id: string,
  user: string,
  access: Awaited<ReturnType<typeof rights>>
) {
  const trip = await db.rentalBooking.findUnique({ where: { id }, select: tripSelect });
  if (!trip) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê.");
  const role =
    trip.customerId === user
      ? "CUSTOMER"
      : trip.owner?.userId === user
        ? "OWNER"
        : trip.driver?.userId === user
          ? "DRIVER"
          : null;
  if (!role && !access.manage && !access.finance) deny();
  if (trip.status !== "COMPLETED" || !trip.vehicle)
    throw new ApiError(409, "FINE_TRIP", "Chỉ tiếp nhận phạt nguội cho đơn thuê xe đã hoàn tất.");
  return {
    trip,
    role,
    manage: !role && access.manage,
    finance: !role && access.finance,
    canOpen: role === "OWNER" || (!role && access.manage)
  };
}
export const scope = (id: string, user: string, kind: Stage) => "fines/" + id + "/" + user + "/" + kind;
function evidence(id: string, user: string, kind: Stage, upload?: Notice["upload"]) {
  if (!upload) return {};
  const { objectKey, mimeType } = verifyEvidence(scope(id, user, kind), upload, true);
  return { objectKey, mimeType };
}
function parties(t: Trip) {
  return { CUSTOMER: t.customerId, OWNER: t.owner?.userId, DRIVER: t.driver?.userId };
}
type Update = Partial<
  Pick<
    TrafficFine,
    | "responsible"
    | "payee"
    | "paymentRef"
    | "paymentMethod"
    | "settledAt"
    | "ownerLedgerId"
    | "customerLedgerId"
  >
> & { status: TrafficFine["status"]; dueAmount?: number };
async function payWallet(tx: Tx, t: Trip, f: TrafficFine, userId: string, amount: number): Promise<Update> {
  if (
    userId !== t.customerId ||
    f.responsible !== "CUSTOMER" ||
    !(f.payee === "OWNER" || f.payee === "PLATFORM")
  )
    deny();
  const debited = await tx.customerWallet.updateMany({
    where: { userId, availableBalance: { gte: amount } },
    data: { availableBalance: { decrement: amount } }
  });
  if (!debited.count)
    throw new ApiError(
      422,
      "FINE_BALANCE",
      "Số dư khả dụng không đủ. Vui lòng nạp thêm tiền hoặc thanh toán ngoài ví."
    );
  const wallet = await tx.customerWallet.findUniqueOrThrow({ where: { userId } });
  const description = "Hoàn ứng phạt nguội " + f.noticeNo + " · " + t.bookingCode;
  const debit = await tx.customerWalletTransaction.create({
    data: {
      walletId: wallet.id,
      rentalId: t.id,
      type: "SETTLEMENT",
      amount: -amount,
      availableDelta: -amount,
      description
    }
  });
  let ownerLedgerId = null;
  if (f.payee === "OWNER") {
    if (!t.ownerId) deny();
    const owner = await tx.ownerWallet.upsert({
      where: { ownerId: t.ownerId },
      create: { ownerId: t.ownerId, availableBalance: amount },
      update: { availableBalance: { increment: amount } }
    });
    const credit = await tx.ownerWalletTransaction.create({
      data: {
        walletId: owner.id,
        rentalId: t.id,
        type: "SETTLEMENT",
        amount,
        availableDelta: amount,
        description
      }
    });
    ownerLedgerId = credit.id;
  }
  return {
    status: "SETTLED",
    paymentMethod: "WALLET",
    customerLedgerId: debit.id,
    ownerLedgerId,
    settledAt: new Date()
  };
}

const messages = {
  OPEN: "Đã tiếp nhận chứng từ và chờ xác minh.",
  ASSIGN: "Đã có kết luận xác minh. Mở hồ sơ để xem và phản hồi.",
  DISMISS: "Đã đóng hồ sơ, không truy thu.",
  APPEAL: "Đã tiếp nhận khiếu nại. Tạm dừng thu tiền.",
  ACCEPT: "Đã xác nhận trách nhiệm. Khoản này chưa thanh toán.",
  SUBMIT_RECEIPT: "Đã gửi biên lai và chờ đối soát. Không thanh toán thêm.",
  PAY_WALLET: "Đã thanh toán và đối soát qua ví.",
  CONFIRM: "Đã đối soát biên lai thanh toán ngoài ví.",
  REJECT: "Biên lai chưa được chấp nhận. Xem lý do trước khi gửi lại."
};
async function log(
  tx: Tx,
  trip: Trip,
  fine: TrafficFine,
  user: string,
  role: string,
  action: keyof typeof messages,
  note: string,
  file: { objectKey?: string; mimeType?: string },
  reference?: string
) {
  const event = await tx.trafficFineEvent.create({
    data: {
      fineId: fine.id,
      version: fine.version,
      actorId: user,
      role,
      action,
      note,
      status: fine.status,
      amount: fine.dueAmount ?? fine.amount,
      responsible: fine.responsible,
      payee: fine.payee,
      reference,
      ...file
    }
  });
  await tx.auditLog.create({
    data: {
      actorId: user,
      entityId: trip.id,
      entityType: "RENTAL",
      action: "FINE_" + action,
      metadata: {
        fineId: fine.id,
        eventId: event.id,
        version: fine.version,
        status: fine.status,
        amount: Number(event.amount),
        customerLedgerId: fine.customerLedgerId,
        ownerLedgerId: fine.ownerLedgerId
      }
    }
  });
  if (action !== "OPEN") await queueRentalPdfs(tx, trip.id, "bundle");
  const notifications = [];
  const seen = new Set<string>();
  for (const [party, userId] of Object.entries(parties(trip))) {
    if (!userId || seen.has(userId) || (action === "OPEN" && party !== "OWNER")) continue;
    seen.add(userId);
    const url = party === "CUSTOMER" ? "/customer" : party === "OWNER" ? "/owner" : "/driver";
    const message =
      action === "ASSIGN"
        ? fine.responsible === party
          ? "Bạn được đề nghị nộp " +
            Number(fine.dueAmount).toLocaleString("vi-VN") +
            " đồng. Hãy xem chứng từ để xác nhận hoặc khiếu nại."
          : "Đã có kết luận xác minh. Bạn không phải nộp tiền theo kết luận này."
        : messages[action];
    notifications.push(
      await tx.notification.create({
        data: {
          userId,
          channel: "IN_APP",
          title: "Phạt nguội · " + trip.bookingCode,
          body: message + " Xem mục Phạt nguội trong lịch sử đơn thuê.",
          data: { rentalId: trip.id, fineId: fine.id, url }
        }
      })
    );
  }
  return { fine, notifications };
}

export async function writeFine(
  id: string,
  user: string,
  request: { notice: Notice } | { fineId: string; cmd: Command }
) {
  const access = await rights(user);
  const result = await prisma
    .$transaction(
      async (tx) => {
        // Serialize only this booking. The historical booking and its invoice remain untouched.
        await tx.$queryRaw`SELECT id FROM rental_bookings WHERE id = ${id} FOR UPDATE`;
        const { trip, role, canOpen, manage, finance } = await tripInfo(tx, id, user, access);
        if ("notice" in request) {
          if (!canOpen) deny();
          const { upload, plateNumber, ...fields } = request.notice;
          const match = identifyVehicle(trip, fields.occurredAt, plateNumber);
          const file = evidence(id, user, "NOTICE", upload);
          const existing = await tx.trafficFine.findMany({
            where: {
              vehicleId: match.vehicleId,
              OR: [{ rentalId: id }, { occurredAt: fields.occurredAt }]
            },
            select: { noticeNo: true, occurredAt: true, violation: true, status: true }
          });
          if (
            existing.some(
              (row) =>
                normalize(row.noticeNo) === normalize(fields.noticeNo) ||
                (row.status !== "DISMISSED" &&
                  row.occurredAt.getTime() === fields.occurredAt.getTime() &&
                  normalize(row.violation) === normalize(fields.violation))
            )
          )
            throw new ApiError(
              409,
              "FINE_DUPLICATE",
              "Đã có hồ sơ cùng số thông báo hoặc cùng hành vi và thời điểm cho xe này."
            );
          const fine = await tx.trafficFine.create({
            data: { ...fields, ...match, rentalId: id, noticeKey: noticeKey(fields.issuer, fields.noticeNo) }
          });
          return log(tx, trip, fine, user, role ?? "OPERATIONS", "OPEN", fields.violation, file);
        }
        const { cmd, fineId } = request;
        const f = await tx.trafficFine.findFirst({ where: { id: fineId, rentalId: id } });
        if (!f) throw new ApiError(404, "FINE_NOT_FOUND", "Không tìm thấy hồ sơ thuộc đơn này.");
        const ops = cmd.action === "ASSIGN" || cmd.action === "DISMISS";
        const accounting = cmd.action === "CONFIRM" || cmd.action === "REJECT";
        if (ops ? !manage : accounting ? !finance : !role || role !== f.responsible) deny();
        assertTransition(f, cmd);
        let update: Update;
        let note: string = "note" in cmd ? cmd.note : messages[cmd.action];
        let file: ReturnType<typeof evidence> = {};
        let reference: string | undefined;
        switch (cmd.action) {
          case "ASSIGN": {
            if (!parties(trip)[cmd.responsible] || (cmd.payee === "OWNER" && !trip.owner))
              throw new ApiError(422, "FINE_PARTY", "Bên được chọn không thuộc chuyến này.");
            if (trip.extraCharges.length && !cmd.priorChargeCheck)
              throw new ApiError(
                422,
                "FINE_PRIOR",
                "Hãy đối chiếu và ghi rõ lý do khoản này chưa thu trong phụ phí trả xe."
              );
            if (cmd.priorChargeCheck) note += "\nĐối chiếu phí cũ · " + cmd.priorChargeCheck;
            if (cmd.payee !== "AUTHORITY") {
              if (!cmd.upload)
                throw new ApiError(422, "FINE_ADVANCE", "Cần chứng từ xác minh bên đã nộp phạt thay.");
              file = evidence(id, user, "ADVANCE", cmd.upload);
            } else if (cmd.upload)
              throw new ApiError(422, "FINE_ADVANCE", "Không đính kèm chứng từ ứng trước khi nộp trực tiếp.");
            update = {
              status: "NOTIFIED",
              responsible: cmd.responsible,
              payee: cmd.payee,
              dueAmount: cmd.amount
            };
            break;
          }
          case "DISMISS":
            update = { status: "DISMISSED", dueAmount: 0, responsible: null, payee: null };
            break;
          case "APPEAL":
            file = evidence(id, user, "APPEAL", cmd.upload);
            update = { status: "APPEALED" };
            break;
          case "ACCEPT":
            update = { status: "ACCEPTED" };
            break;
          case "PAY_WALLET":
            update = await payWallet(tx, trip, f, user, cmd.amount);
            reference = update.customerLedgerId ?? undefined;
            break;
          case "SUBMIT_RECEIPT":
            file = evidence(id, user, "PAYMENT", cmd.upload);
            reference = normalize(cmd.reference);
            update = { status: "PAYMENT_REVIEW", paymentRef: reference };
            break;
          case "CONFIRM":
            reference = f.paymentRef!;
            update = { status: "SETTLED", paymentMethod: "EXTERNAL", settledAt: new Date() };
            break;
          case "REJECT":
            reference = f.paymentRef!;
            update = { status: "ACCEPTED", paymentRef: null };
            break;
        }
        const fine = await tx.trafficFine.update({
          where: { id: f.id },
          data: { ...update, version: { increment: 1 } }
        });
        return log(
          tx,
          trip,
          fine,
          user,
          role ?? (ops ? "OPERATIONS" : "FINANCE"),
          cmd.action,
          note,
          file,
          reference
        );
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
    )
    .catch((err: unknown) => {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")
        throw new ApiError(
          409,
          "FINE_DUPLICATE",
          "Số thông báo, tệp hoặc mã thanh toán đã được sử dụng. Vui lòng kiểm tra lại."
        );
      throw err;
    });
  emitAdmin();
  for (const n of result.notifications) {
    emitToUser(n.userId, "notification.created", n);
    emitToUser(n.userId, "rental.fine.updated", { rentalId: id });
    if (result.fine.paymentMethod === "WALLET") emitToUser(n.userId, "wallet.updated", { rentalId: id });
    void deliverStoredNotification(n).catch(() => undefined);
  }
  return { id: result.fine.id, status: result.fine.status, version: result.fine.version };
}
