import { emitToUser, emitAdmin } from "../../realtime/socket";
import {
  Prisma,
  type PartnerLedgerType,
  type Payment,
  type PaymentMethod,
  type PaymentPurpose,
  type PaymentStatus,
  type PayeeType,
  type RefundStatus
} from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { createPaymentReference, createVietQrDetails } from "../payments/payment.service";
import { writeFinancialAudit } from "./finance-audit";

type Db = Prisma.TransactionClient;

export async function walletHistory(
  userId: string,
  kind: "CUSTOMER" | "OWNER" | "DRIVER",
  query: { page: number; limit: number }
) {
  return prisma.$transaction(
    async (tx) => {
      const wallet =
        kind === "CUSTOMER"
          ? await tx.customerWallet.findUnique({ where: { userId } })
          : kind === "OWNER"
            ? await tx.ownerWallet.findFirst({ where: { owner: { userId } } })
            : await tx.driverWallet.findFirst({ where: { driver: { userId } } });
      if (!wallet) return { items: [], total: 0, page: 1, limit: query.limit };
      const where = { walletId: wallet.id };
      const total =
        kind === "CUSTOMER"
          ? await tx.customerWalletTransaction.count({ where })
          : kind === "OWNER"
            ? await tx.ownerWalletTransaction.count({ where })
            : await tx.walletTransaction.count({ where });
      const page = Math.min(query.page, Math.max(1, Math.ceil(total / query.limit)));
      const args = {
        where,
        orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
        skip: (page - 1) * query.limit,
        take: query.limit
      };
      const items =
        kind === "CUSTOMER"
          ? await tx.customerWalletTransaction.findMany(args)
          : kind === "OWNER"
            ? await tx.ownerWalletTransaction.findMany(args)
            : await tx.walletTransaction.findMany(args);
      return { items, total, page, limit: query.limit };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
  );
}

function capturedAmount(payment: Payment) {
  const captured = Number(payment.capturedAmount);
  return captured > 0 ? captured : payment.status === "PAID" ? Number(payment.amount) : 0;
}

function paymentStatusAfterRefund(
  payment: Payment,
  refundedAmount: number,
  hasPending: boolean
): PaymentStatus {
  if (refundedAmount >= capturedAmount(payment)) return "REFUNDED";
  if (hasPending) return "REFUND_PENDING";
  return capturedAmount(payment) < Number(payment.amount) ? "PARTIALLY_PAID" : "PAID";
}

async function customerLedger(
  tx: Db,
  input: {
    walletId: string;
    rentalId?: string;
    topUpId?: string;
    amount: number;
    availableDelta?: number;
    heldDelta?: number;
    pendingSettlementDelta?: number;
    platformReceivableDelta?: number;
    type:
      | "TOP_UP"
      | "HOLD"
      | "CAPTURE"
      | "RELEASE"
      | "RENTAL_PAYMENT"
      | "SETTLEMENT"
      | "RECEIVABLE"
      | "REFUND"
      | "ADJUSTMENT";
    description: string;
  }
) {
  return tx.customerWalletTransaction.create({
    data: {
      walletId: input.walletId,
      rentalId: input.rentalId,
      topUpId: input.topUpId,
      amount: input.amount,
      availableDelta: input.availableDelta ?? 0,
      heldDelta: input.heldDelta ?? 0,
      pendingSettlementDelta: input.pendingSettlementDelta ?? 0,
      platformReceivableDelta: input.platformReceivableDelta ?? 0,
      type: input.type,
      description: input.description
    }
  });
}

async function ownerLedger(
  tx: Db,
  input: {
    walletId: string;
    rentalId?: string;
    amount: number;
    availableDelta?: number;
    heldDelta?: number;
    pendingSettlementDelta?: number;
    platformReceivableDelta?: number;
    type: PartnerLedgerType;
    description: string;
  }
) {
  return tx.ownerWalletTransaction.create({
    data: {
      walletId: input.walletId,
      rentalId: input.rentalId,
      amount: input.amount,
      availableDelta: input.availableDelta ?? 0,
      heldDelta: input.heldDelta ?? 0,
      pendingSettlementDelta: input.pendingSettlementDelta ?? 0,
      platformReceivableDelta: input.platformReceivableDelta ?? 0,
      type: input.type,
      description: input.description
    }
  });
}

async function driverLedger(
  tx: Db,
  input: {
    walletId: string;
    rentalId?: string;
    amount: number;
    availableDelta?: number;
    heldDelta?: number;
    pendingSettlementDelta?: number;
    platformReceivableDelta?: number;
    type: PartnerLedgerType;
    description: string;
  }
) {
  return tx.walletTransaction.create({
    data: {
      walletId: input.walletId,
      rentalId: input.rentalId,
      amount: input.amount,
      availableDelta: input.availableDelta ?? 0,
      heldDelta: input.heldDelta ?? 0,
      pendingSettlementDelta: input.pendingSettlementDelta ?? 0,
      platformReceivableDelta: input.platformReceivableDelta ?? 0,
      type: input.type,
      description: input.description
    }
  });
}

export async function getCustomerWallet(userId: string) {
  const wallet = await prisma.customerWallet.upsert({
    where: { userId },
    create: { userId },
    update: {}
  });
  const [transactions, pendingTopUps] = await Promise.all([
    prisma.customerWalletTransaction.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: "desc" },
      take: 10
    }),
    prisma.walletTopUp.findMany({
      where: { customerId: userId, status: "PENDING", expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" }
    })
  ]);
  const availableBalance = Number(wallet.availableBalance);
  return {
    ...wallet,
    balance: availableBalance,
    availableBalance,
    heldBalance: Number(wallet.heldBalance),
    pendingSettlement: Number(wallet.pendingSettlement),
    platformReceivable: Number(wallet.platformReceivable),
    transactions,
    pendingTopUps
  };
}

export async function createTopUp(userId: string, amount: number) {
  const reference = createPaymentReference("TOPUP");
  const expiresAt = new Date(Date.now() + env.vietQrPaymentTtlMinutes * 60_000);
  const topUp = await prisma.$transaction(async (tx) => {
    const created = await tx.walletTopUp.create({
      data: { customerId: userId, amount, paymentReference: reference, expiresAt }
    });
    await writeFinancialAudit(tx, {
      actorId: userId,
      action: "WALLET_TOP_UP_CREATED",
      entityType: "WALLET_TOP_UP",
      entityId: created.id,
      metadata: { amount, reference, expiresAt: expiresAt.toISOString() }
    });
    return created;
  });
  return { ...topUp, vietQr: createVietQrDetails(reference, amount, expiresAt) };
}

export async function holdCustomerWallet(
  tx: Db,
  input: { userId: string; rentalId: string; amount: number; description?: string }
) {
  if (input.amount <= 0) return;
  const wallet = await tx.customerWallet.upsert({
    where: { userId: input.userId },
    create: { userId: input.userId },
    update: {}
  });
  const held = await tx.customerWallet.updateMany({
    where: { id: wallet.id, availableBalance: { gte: input.amount } },
    data: {
      availableBalance: { decrement: input.amount },
      heldBalance: { increment: input.amount }
    }
  });
  if (!held.count) {
    throw new ApiError(422, "WALLET_INSUFFICIENT_BALANCE", "So du vi khong du de thanh toan & giu coc");
  }
  await customerLedger(tx, {
    walletId: wallet.id,
    rentalId: input.rentalId,
    amount: 0,
    availableDelta: -input.amount,
    heldDelta: input.amount,
    type: "HOLD",
    description: input.description ?? `Hold rental & security deposit for ${input.rentalId}`
  });
  await writeFinancialAudit(tx, {
    actorId: input.userId,
    action: "WALLET_FUNDS_HELD",
    entityType: "RENTAL",
    entityId: input.rentalId,
    metadata: { amount: input.amount, walletId: wallet.id }
  });
}

export async function createRefundRequestTx(
  tx: Db,
  input: { payment: Payment; amount: number; reason: string; requestedById: string }
) {
  if (input.amount <= 0) throw new ApiError(422, "REFUND_AMOUNT_INVALID", "So tien hoan phai lon hon 0");
  const reserved = await tx.refundRequest.aggregate({
    where: { paymentId: input.payment.id, status: { in: ["PENDING", "APPROVED"] } },
    _sum: { amount: true }
  });
  const refundable = capturedAmount(input.payment) - Number(reserved._sum.amount ?? 0);
  if (input.amount > refundable) {
    throw new ApiError(422, "REFUND_AMOUNT_EXCEEDED", "So tien hoan vuot qua so tien da thu", {
      refundable,
      requested: input.amount
    });
  }
  const request = await tx.refundRequest.create({
    data: {
      paymentId: input.payment.id,
      rentalId: input.payment.rentalId,
      customerId: input.payment.customerId,
      amount: input.amount,
      reason: input.reason,
      requestedById: input.requestedById
    }
  });
  const wallet = await tx.customerWallet.upsert({
    where: { userId: input.payment.customerId },
    create: { userId: input.payment.customerId, pendingSettlement: input.amount },
    update: { pendingSettlement: { increment: input.amount } }
  });
  await customerLedger(tx, {
    walletId: wallet.id,
    rentalId: input.payment.rentalId,
    amount: input.amount,
    pendingSettlementDelta: input.amount,
    type: "SETTLEMENT",
    description: `Chờ duyệt hoàn tiền ${request.id}`
  });
  await tx.payment.update({ where: { id: input.payment.id }, data: { status: "REFUND_PENDING" } });
  await writeFinancialAudit(tx, {
    actorId: input.requestedById,
    action: "REFUND_REQUESTED",
    entityType: "REFUND_REQUEST",
    entityId: request.id,
    metadata: { paymentId: input.payment.id, rentalId: input.payment.rentalId, amount: input.amount }
  });
  return request;
}

export async function requestRentalRefund(
  userId: string,
  rentalId: string,
  input: { amount: number; reason: string }
) {
  return prisma.$transaction(
    async (tx) => {
      const rental = await tx.rentalBooking.findFirst({
        where: { id: rentalId, customerId: userId },
        select: { status: true }
      });
      if (
        rental &&
        ![
          "COMPLETED",
          "CANCELLED_BY_CUSTOMER",
          "CANCELLED_BY_OWNER",
          "CANCELLED_BY_SYSTEM",
          "EXPIRED"
        ].includes(rental.status)
      )
        throw new ApiError(
          409,
          "REFUND_BEFORE_SETTLEMENT",
          "Hãy hoàn tất quyết toán đơn trước khi yêu cầu hoàn tiền."
        );
      const payment = await tx.payment.findFirst({
        where: { rentalId, customerId: userId, status: { in: ["PAID", "PARTIALLY_PAID", "REFUND_PENDING"] } },
        orderBy: { createdAt: "desc" }
      });
      if (!payment) throw new ApiError(404, "PAYMENT_NOT_FOUND", "Khong tim thay giao dich hop le");
      return createRefundRequestTx(tx, { payment, ...input, requestedById: userId });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function createRentalPayment(
  tx: Db,
  input: {
    userId: string;
    rentalId: string;
    rentalComponentAmount: number;
    depositHoldAmount: number;
    method: PaymentMethod;
    purpose?: PaymentPurpose;
  }
) {
  const totalAmount = Math.round(input.rentalComponentAmount + input.depositHoldAmount);
  const purpose = input.purpose ?? "RENTAL_INITIAL";

  if (input.method === "WALLET") {
    await holdCustomerWallet(tx, {
      userId: input.userId,
      rentalId: input.rentalId,
      amount: totalAmount,
      description: `Hold rental (${input.rentalComponentAmount}) + deposit (${input.depositHoldAmount})`
    });
    const payment = await tx.payment.create({
      data: {
        rentalId: input.rentalId,
        customerId: input.userId,
        purpose,
        amount: totalAmount,
        rentalComponentAmount: input.rentalComponentAmount,
        depositHoldAmount: input.depositHoldAmount,
        authorizedAmount: totalAmount,
        method: "WALLET",
        provider: "GORENT_WALLET",
        status: "AUTHORIZED"
      }
    });
    await writeFinancialAudit(tx, {
      actorId: input.userId,
      action: "WALLET_PAYMENT_AUTHORIZED",
      entityType: "PAYMENT",
      entityId: payment.id,
      metadata: { rentalId: input.rentalId, totalAmount, depositHoldAmount: input.depositHoldAmount }
    });
    return payment;
  }

  if (input.method === "VIETQR") {
    const reference = createPaymentReference("RENTAL");
    const expiresAt = new Date(Date.now() + env.rentalPaymentTtlMinutes * 60_000);
    const payment = await tx.payment.create({
      data: {
        rentalId: input.rentalId,
        customerId: input.userId,
        purpose,
        amount: totalAmount,
        rentalComponentAmount: input.rentalComponentAmount,
        depositHoldAmount: input.depositHoldAmount,
        method: "VIETQR",
        provider: "VIETQR",
        paymentReference: reference,
        expiresAt,
        status: "PENDING"
      }
    });
    await writeFinancialAudit(tx, {
      actorId: input.userId,
      action: "VIETQR_PAYMENT_CREATED",
      entityType: "PAYMENT",
      entityId: payment.id,
      metadata: { rentalId: input.rentalId, totalAmount, reference }
    });
    return payment;
  }

  // CASH payment: recorded as PENDING until completion or handover
  const payment = await tx.payment.create({
    data: {
      rentalId: input.rentalId,
      customerId: input.userId,
      purpose,
      amount: totalAmount,
      rentalComponentAmount: input.rentalComponentAmount,
      depositHoldAmount: input.depositHoldAmount,
      method: "CASH",
      status: "PENDING"
    }
  });
  return payment;
}

export async function settleCancelledRentalPayment(
  tx: Db,
  rentalId: string,
  cancellationFee: number,
  actorId?: string
) {
  const rental = await tx.rentalBooking.findUniqueOrThrow({ where: { id: rentalId } });
  const payments = await tx.payment.findMany({ where: { rentalId } });
  let totalCollected = 0;

  for (const payment of payments) {
    if (payment.method === "WALLET" && payment.status === "AUTHORIZED") {
      const authorized = Number(payment.authorizedAmount || payment.amount);
      const feeToTake = Math.max(0, cancellationFee - totalCollected);
      const captured = Math.min(feeToTake, authorized);
      const released = authorized - captured;
      totalCollected += captured;
      const wallet = await tx.customerWallet.findUniqueOrThrow({ where: { userId: payment.customerId } });
      await tx.customerWallet.update({
        where: { id: wallet.id },
        data: {
          heldBalance: { decrement: authorized },
          availableBalance: { increment: released }
        }
      });
      if (captured > 0) {
        await customerLedger(tx, {
          walletId: wallet.id,
          rentalId,
          amount: -captured,
          heldDelta: -captured,
          type: "CAPTURE",
          description: `Capture cancellation fee for rental ${rental.bookingCode}`
        });
      }
      if (released > 0) {
        await customerLedger(tx, {
          walletId: wallet.id,
          rentalId,
          amount: 0,
          availableDelta: released,
          heldDelta: -released,
          type: "RELEASE",
          description: `Release hold on cancelled rental ${rental.bookingCode}`
        });
      }
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          amount: captured,
          capturedAmount: captured,
          status: captured > 0 ? "PAID" : "VOIDED",
          paidAt: captured > 0 ? new Date() : null
        }
      });
      continue;
    }

    if (payment.status === "PENDING") {
      const feeRemaining = Math.max(0, cancellationFee - totalCollected);
      await tx.payment.update({
        where: { id: payment.id },
        data: feeRemaining > 0 ? { amount: feeRemaining } : { status: "VOIDED" }
      });
      continue;
    }

    if (["PAID", "PARTIALLY_PAID"].includes(payment.status)) {
      const paid = capturedAmount(payment);
      const feeRemaining = Math.max(0, cancellationFee - totalCollected);
      const feeKept = Math.min(paid, feeRemaining);
      totalCollected += feeKept;
      const refundable = Math.max(0, paid - feeKept);
      if (refundable > 0) {
        await createRefundRequestTx(tx, {
          payment,
          amount: refundable,
          reason: `Hoan tien huy don ${rental.bookingCode}`,
          requestedById: actorId ?? rental.customerId
        });
      }
    }
  }

  await writeFinancialAudit(tx, {
    actorId: actorId ?? rental.customerId,
    action: "RENTAL_CANCEL_PAYMENT_SETTLED",
    entityType: "RENTAL",
    entityId: rentalId,
    metadata: { cancellationFee, totalCollected }
  });
  return { collected: totalCollected >= cancellationFee, totalCollected };
}

export async function reconcileCompletedRentalSettlement(
  tx: Db,
  input: {
    rentalId: string;
    customerId: string;
    finalTotal: number;
    depositRefundedAmount: number;
    dispute?: { method: PaymentMethod; held: number };
    actorId?: string;
  }
) {
  const payments = await tx.payment.findMany({
    where: { rentalId: input.rentalId, status: { notIn: ["VOIDED", "FAILED"] } },
    orderBy: { createdAt: "asc" }
  });
  const primary = payments.find((p) => p.purpose === "RENTAL_INITIAL") ?? payments[0];
  if (
    input.dispute &&
    !(input.dispute.method === "CASH" && !primary && !payments.length && input.dispute.held === 0) &&
    (!primary ||
      primary.method !== input.dispute.method ||
      payments.some(
        (p) =>
          p.customerId !== input.customerId ||
          p.method !== primary.method ||
          ["REFUND_PENDING", "REFUNDED"].includes(p.status) ||
          Number(p.refundedAmount) > 0
      ) ||
      (primary.method === "CASH"
        ? input.dispute.held !== 0
        : Number(primary.depositHoldAmount) !== input.dispute.held) ||
      (primary.method === "WALLET" && primary.status !== "AUTHORIZED") ||
      (primary.method === "VIETQR" && primary.status !== "PAID"))
  )
    throw new ApiError(
      409,
      "DISPUTE_PAYMENT_MISMATCH",
      "Giao dịch và tiền cọc chưa khớp. Hãy đối soát trước khi chốt."
    );
  if (!primary) {
    return tx.payment.create({
      data: {
        rentalId: input.rentalId,
        customerId: input.customerId,
        amount: input.finalTotal,
        rentalComponentAmount: input.finalTotal,
        capturedAmount: input.finalTotal,
        method: "CASH",
        status: "PAID",
        paidAt: new Date()
      }
    });
  }

  if (primary.method === "CASH") {
    await tx.payment.update({
      where: { id: primary.id },
      data: {
        amount: input.finalTotal,
        rentalComponentAmount: input.finalTotal,
        depositHoldAmount: 0,
        capturedAmount: input.finalTotal,
        status: "PAID",
        paidAt: new Date()
      }
    });
    return primary;
  }

  if (primary.method === "WALLET") {
    const authorizedPayments = payments.filter((p) => p.method === "WALLET" && p.status === "AUTHORIZED");
    const totalAuthorized = authorizedPayments.reduce(
      (sum, p) => sum + Number(p.authorizedAmount || p.amount),
      0
    );
    const alreadyCaptured = payments
      .filter((p) => p.status === "PAID" || p.status === "PARTIALLY_PAID")
      .reduce((sum, p) => sum + capturedAmount(p), 0);

    const remainingOwed = Math.max(0, input.finalTotal - alreadyCaptured);
    const heldCapture = Math.min(totalAuthorized, remainingOwed);
    const released = Math.max(0, totalAuthorized - heldCapture);
    const extraNeeded = Math.max(0, remainingOwed - heldCapture);

    const wallet = await tx.customerWallet.upsert({
      where: { userId: input.customerId },
      create: { userId: input.customerId },
      update: { updatedAt: new Date() }
    });
    if (
      Number(wallet.heldBalance) < totalAuthorized ||
      (input.dispute && released !== input.depositRefundedAmount)
    )
      throw new ApiError(409, "WALLET_HOLD_MISMATCH", "Số tiền tạm giữ trong ví chưa khớp với quyết toán.");
    const availableCapture = Math.min(extraNeeded, Number(wallet.availableBalance));
    const receivable = extraNeeded - availableCapture;

    if (totalAuthorized > 0 || availableCapture > 0 || receivable > 0) {
      await tx.customerWallet.update({
        where: { id: wallet.id },
        data: {
          availableBalance: { increment: released - availableCapture },
          heldBalance: { decrement: totalAuthorized },
          platformReceivable: { increment: receivable }
        }
      });
    }
    if (heldCapture > 0) {
      await customerLedger(tx, {
        walletId: wallet.id,
        rentalId: input.rentalId,
        amount: -heldCapture,
        heldDelta: -heldCapture,
        type: "CAPTURE",
        description: `Thu tiền thuê và phụ phí đơn ${input.rentalId}`
      });
    }
    if (released > 0) {
      await customerLedger(tx, {
        walletId: wallet.id,
        rentalId: input.rentalId,
        amount: 0,
        availableDelta: released,
        heldDelta: -released,
        type: "RELEASE",
        description: `Trả cọc còn dư vào ví cho đơn ${input.rentalId}`
      });
    }
    if (availableCapture > 0) {
      await customerLedger(tx, {
        walletId: wallet.id,
        rentalId: input.rentalId,
        amount: -availableCapture,
        availableDelta: -availableCapture,
        type: "CAPTURE",
        description: `Thu phần phí vượt cọc cho đơn ${input.rentalId}`
      });
    }
    if (receivable > 0) {
      await customerLedger(tx, {
        walletId: wallet.id,
        rentalId: input.rentalId,
        amount: receivable,
        platformReceivableDelta: receivable,
        type: "RECEIVABLE",
        description: `Còn phải thu cho đơn ${input.rentalId}`
      });
    }

    const extensions = authorizedPayments.filter((p) => p.id !== primary.id);
    const extensionTotal = extensions.reduce((sum, p) => sum + Number(p.amount), 0);
    const totalCapturedOnPrimary = heldCapture + availableCapture - extensionTotal;
    await tx.payment.update({
      where: { id: primary.id },
      data: {
        amount: input.finalTotal - extensionTotal,
        capturedAmount: totalCapturedOnPrimary,
        status: receivable > 0 ? "PARTIALLY_PAID" : "PAID",
        paidAt: new Date()
      }
    });
    for (const extraP of extensions) {
      await tx.payment.update({
        where: { id: extraP.id },
        data: { status: "PAID", capturedAmount: extraP.amount, paidAt: new Date() }
      });
    }
    await writeFinancialAudit(tx, {
      actorId: input.actorId,
      action: "WALLET_RENTAL_SETTLED",
      entityType: "PAYMENT",
      entityId: primary.id,
      metadata: {
        rentalId: input.rentalId,
        totalAuthorized,
        heldCapture,
        released,
        availableCapture,
        receivable
      }
    });
    return primary;
  }

  // VIETQR settlement
  const paidTotal = payments
    .filter((p) => ["PAID", "PARTIALLY_PAID", "REFUND_PENDING"].includes(p.status))
    .reduce((sum, p) => sum + capturedAmount(p), 0);
  if (paidTotal === 0) {
    throw new ApiError(409, "PAYMENT_REQUIRED", "Don thue chua duoc thanh toan VietQR");
  }
  const diff = input.finalTotal - paidTotal;
  if (input.dispute && Math.max(0, -diff) !== input.depositRefundedAmount)
    throw new ApiError(409, "REFUND_MISMATCH", "Số tiền đã thu không khớp với tiền cọc cần hoàn.");
  if (diff < 0) {
    await createRefundRequestTx(tx, {
      payment: primary,
      amount: Math.abs(diff),
      reason: `Hoàn cọc dư sau quyết toán đơn ${input.rentalId}`,
      requestedById: input.actorId ?? input.customerId
    });
  } else if (diff > 0) {
    const wallet = await tx.customerWallet.upsert({
      where: { userId: input.customerId },
      create: { userId: input.customerId, platformReceivable: diff },
      update: { platformReceivable: { increment: diff } }
    });
    await customerLedger(tx, {
      walletId: wallet.id,
      rentalId: input.rentalId,
      amount: diff,
      platformReceivableDelta: diff,
      type: "RECEIVABLE",
      description: `Còn phải thu sau chuyến ${input.rentalId}`
    });
    await tx.payment.update({
      where: { id: primary.id },
      data: { amount: input.finalTotal, status: "PARTIALLY_PAID" }
    });
  }
  return primary;
}

export async function settleOwnerRental(
  tx: Db,
  input: {
    rentalId: string;
    ownerId: string;
    ownerUserId: string;
    grossAmount: number;
    commissionAmount: number;
    withholdingTaxAmount: number;
    taxableBase: number;
    taxRate: number;
    taxRuleCode: string;
    passthroughAmount: number;
    paymentMethod: PaymentMethod;
    actorId?: string;
  }
) {
  const netCredit = Math.max(
    0,
    input.grossAmount - input.commissionAmount - input.withholdingTaxAmount + input.passthroughAmount
  );
  const isCash = input.paymentMethod === "CASH";
  const amountOwedToPlatform = input.commissionAmount + input.withholdingTaxAmount;

  const wallet = await tx.ownerWallet.upsert({
    where: { ownerId: input.ownerId },
    create: {
      ownerId: input.ownerId,
      pendingSettlement: isCash ? 0 : netCredit,
      platformReceivable: isCash ? amountOwedToPlatform : 0
    },
    update: isCash
      ? { platformReceivable: { increment: amountOwedToPlatform } }
      : { pendingSettlement: { increment: netCredit } }
  });

  if (input.grossAmount > 0) {
    await ownerLedger(tx, {
      walletId: wallet.id,
      rentalId: input.rentalId,
      amount: input.grossAmount,
      pendingSettlementDelta: isCash ? 0 : input.grossAmount,
      type: "RENTAL_EARNING",
      description: `Gross partner rental income (${input.paymentMethod})`
    });
  }
  if (input.commissionAmount > 0) {
    await ownerLedger(tx, {
      walletId: wallet.id,
      rentalId: input.rentalId,
      amount: -input.commissionAmount,
      pendingSettlementDelta: isCash ? 0 : -input.commissionAmount,
      platformReceivableDelta: isCash ? input.commissionAmount : 0,
      type: "COMMISSION",
      description: `Platform commission`
    });
  }
  if (input.withholdingTaxAmount > 0) {
    await ownerLedger(tx, {
      walletId: wallet.id,
      rentalId: input.rentalId,
      amount: -input.withholdingTaxAmount,
      pendingSettlementDelta: isCash ? 0 : -input.withholdingTaxAmount,
      platformReceivableDelta: isCash ? input.withholdingTaxAmount : 0,
      type: "TAX_WITHHOLDING",
      description: `Khấu trừ thuế hộ (${input.taxRuleCode})`
    });
    await tx.taxWithholding.create({
      data: {
        rentalId: input.rentalId,
        payeeType: "OWNER",
        payeeUserId: input.ownerUserId,
        taxRuleCode: input.taxRuleCode,
        taxableBase: input.taxableBase,
        taxRate: input.taxRate,
        taxAmount: input.withholdingTaxAmount
      }
    });
  }
  if (input.passthroughAmount > 0) {
    await ownerLedger(tx, {
      walletId: wallet.id,
      rentalId: input.rentalId,
      amount: input.passthroughAmount,
      pendingSettlementDelta: isCash ? 0 : input.passthroughAmount,
      type: "EXTRA_CHARGE_EARNING",
      description: "Thu hộ chi phí (VETC/bến bãi/phạt nguội)"
    });
  }
  if (isCash) {
    await ownerLedger(tx, {
      walletId: wallet.id,
      rentalId: input.rentalId,
      amount: input.grossAmount + input.passthroughAmount,
      type: "CASH_COLLECTION",
      description: "Khách thanh toán tiền mặt trực tiếp cho chủ xe"
    });
  }
  await writeFinancialAudit(tx, {
    actorId: input.actorId,
    action: "OWNER_RENTAL_SETTLED",
    entityType: "RENTAL",
    entityId: input.rentalId,
    metadata: {
      ownerId: input.ownerId,
      grossAmount: input.grossAmount,
      commissionAmount: input.commissionAmount,
      withholdingTaxAmount: input.withholdingTaxAmount,
      netCredit
    }
  });
}

export async function settleDriverRental(
  tx: Db,
  input: {
    rentalId: string;
    driverId: string;
    driverUserId: string;
    grossAmount: number;
    commissionAmount: number;
    withholdingTaxAmount: number;
    taxRate: number;
    taxRuleCode: string;
    paymentMethod: PaymentMethod;
    actorId?: string;
  }
) {
  if (input.grossAmount <= 0) return;
  const netCredit = Math.max(0, input.grossAmount - input.commissionAmount - input.withholdingTaxAmount);
  const isCash = input.paymentMethod === "CASH";
  const wallet = await tx.driverWallet.upsert({
    where: { driverId: input.driverId },
    create: {
      driverId: input.driverId,
      pendingSettlement: isCash ? 0 : netCredit,
      platformReceivable: isCash ? input.commissionAmount + input.withholdingTaxAmount : 0
    },
    update: isCash
      ? { platformReceivable: { increment: input.commissionAmount + input.withholdingTaxAmount } }
      : { pendingSettlement: { increment: netCredit } }
  });
  await driverLedger(tx, {
    walletId: wallet.id,
    rentalId: input.rentalId,
    amount: input.grossAmount,
    pendingSettlementDelta: isCash ? 0 : input.grossAmount,
    type: "RENTAL_EARNING",
    description: `Thù lao lái xe/giao nhận (${input.paymentMethod})`
  });
  if (input.commissionAmount > 0) {
    await driverLedger(tx, {
      walletId: wallet.id,
      rentalId: input.rentalId,
      amount: -input.commissionAmount,
      pendingSettlementDelta: isCash ? 0 : -input.commissionAmount,
      platformReceivableDelta: isCash ? input.commissionAmount : 0,
      type: "COMMISSION",
      description: "Phí nền tảng dịch vụ tài xế"
    });
  }
  if (input.withholdingTaxAmount > 0) {
    await driverLedger(tx, {
      walletId: wallet.id,
      rentalId: input.rentalId,
      amount: -input.withholdingTaxAmount,
      pendingSettlementDelta: isCash ? 0 : -input.withholdingTaxAmount,
      platformReceivableDelta: isCash ? input.withholdingTaxAmount : 0,
      type: "TAX_WITHHOLDING",
      description: `Khấu trừ thuế hộ (${input.taxRuleCode})`
    });
    await tx.taxWithholding.create({
      data: {
        rentalId: input.rentalId,
        payeeType: "DRIVER",
        payeeUserId: input.driverUserId,
        taxRuleCode: input.taxRuleCode,
        taxableBase: input.grossAmount - input.commissionAmount,
        taxRate: input.taxRate,
        taxAmount: input.withholdingTaxAmount
      }
    });
  }
}

export async function settleOwnerPendingBalances() {
  const wallets = await prisma.ownerWallet.findMany({ where: { pendingSettlement: { gt: 0 } } });
  let settled = 0;
  let amount = 0;
  for (const wallet of wallets) {
    const value = Number(wallet.pendingSettlement);
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.ownerWallet.updateMany({
        where: { id: wallet.id, pendingSettlement: wallet.pendingSettlement },
        data: {
          pendingSettlement: { decrement: value },
          availableBalance: { increment: value }
        }
      });
      if (!claimed.count) return;
      await ownerLedger(tx, {
        walletId: wallet.id,
        amount: value,
        availableDelta: value,
        pendingSettlementDelta: -value,
        type: "SETTLEMENT",
        description: "Kết chuyển doanh thu chủ xe định kỳ"
      });
      settled++;
      amount += value;
    });
  }
  return { settled, amount };
}

export async function settleDriverPendingBalances() {
  const wallets = await prisma.driverWallet.findMany({ where: { pendingSettlement: { gt: 0 } } });
  let settled = 0;
  let amount = 0;
  for (const wallet of wallets) {
    const value = Number(wallet.pendingSettlement);
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.driverWallet.updateMany({
        where: { id: wallet.id, pendingSettlement: wallet.pendingSettlement },
        data: {
          pendingSettlement: { decrement: value },
          availableBalance: { increment: value }
        }
      });
      if (!claimed.count) return;
      await driverLedger(tx, {
        walletId: wallet.id,
        amount: value,
        availableDelta: value,
        pendingSettlementDelta: -value,
        type: "SETTLEMENT",
        description: "Kết chuyển thu nhập tài xế định kỳ"
      });
      settled++;
      amount += value;
    });
  }
  return { settled, amount };
}

export async function getOwnerWallet(userId: string) {
  const owner = await prisma.ownerProfile.findUnique({
    where: { userId },
    select: { id: true, totalRentals: true, commissionRate: true, taxProfileType: true }
  });
  if (!owner) throw new ApiError(404, "OWNER_PROFILE_NOT_FOUND", "Chua co ho so chu xe");
  const wallet = await prisma.ownerWallet.upsert({
    where: { ownerId: owner.id },
    create: { ownerId: owner.id },
    update: {}
  });
  const [transactions, withdrawals, aggregate, taxes] = await Promise.all([
    prisma.ownerWalletTransaction.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: "desc" },
      take: 10
    }),
    prisma.withdrawalRequest.findMany({
      where: { ownerId: owner.id },
      orderBy: { createdAt: "desc" },
      take: 50
    }),
    prisma.ownerWalletTransaction.groupBy({
      by: ["type"],
      where: { walletId: wallet.id, status: "COMPLETED" },
      _sum: { amount: true }
    }),
    prisma.taxWithholding.aggregate({
      where: { payeeUserId: userId, payeeType: "OWNER" },
      _sum: { taxAmount: true }
    })
  ]);
  const availableBalance = Number(wallet.availableBalance);
  return {
    id: wallet.id,
    currency: wallet.currency,
    balance: availableBalance,
    availableBalance,
    heldBalance: Number(wallet.heldBalance),
    pendingSettlement: Number(wallet.pendingSettlement),
    platformReceivable: Number(wallet.platformReceivable),
    completedRentals: owner.totalRentals,
    commissionRate: Number(owner.commissionRate ?? env.platformCommissionRate),
    taxProfileType: owner.taxProfileType,
    totalWithholdingTax: Number(taxes._sum.taxAmount ?? 0),
    summary: Object.fromEntries(aggregate.map((item) => [item.type, Number(item._sum.amount ?? 0)])),
    transactions,
    withdrawals
  };
}

export async function getDriverWallet(userId: string) {
  const driver = await prisma.driverProfile.findUnique({
    where: { userId },
    select: { id: true, totalRentals: true, employmentType: true }
  });
  if (!driver) throw new ApiError(404, "DRIVER_PROFILE_NOT_FOUND", "Chua co ho so tai xe");
  const wallet = await prisma.driverWallet.upsert({
    where: { driverId: driver.id },
    create: { driverId: driver.id },
    update: {}
  });
  const [transactions, withdrawals, aggregate, taxes] = await Promise.all([
    prisma.walletTransaction.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: "desc" },
      take: 10
    }),
    prisma.withdrawalRequest.findMany({
      where: { driverId: driver.id },
      orderBy: { createdAt: "desc" },
      take: 50
    }),
    prisma.walletTransaction.groupBy({
      by: ["type"],
      where: { walletId: wallet.id, status: "COMPLETED" },
      _sum: { amount: true }
    }),
    prisma.taxWithholding.aggregate({
      where: { payeeUserId: userId, payeeType: "DRIVER" },
      _sum: { taxAmount: true }
    })
  ]);
  const availableBalance = Number(wallet.availableBalance);
  return {
    id: wallet.id,
    currency: wallet.currency,
    balance: availableBalance,
    pendingBalance: Number(wallet.heldBalance),
    availableBalance,
    heldBalance: Number(wallet.heldBalance),
    pendingSettlement: Number(wallet.pendingSettlement),
    platformReceivable: Number(wallet.platformReceivable),
    completedRentals: driver.totalRentals,
    employmentType: driver.employmentType,
    commissionRate: env.driverCommissionRate,
    totalWithholdingTax: Number(taxes._sum.taxAmount ?? 0),
    summary: Object.fromEntries(aggregate.map((item) => [item.type, Number(item._sum.amount ?? 0)])),
    transactions,
    withdrawals
  };
}

export async function createWithdrawalForPayee(
  userId: string,
  payeeType: PayeeType,
  input: { amount: number; bankCode: string; accountNumber: string; accountName: string }
) {
  return prisma.$transaction(
    async (tx) => {
      if (payeeType === "OWNER") {
        const owner = await tx.ownerProfile.findUnique({ where: { userId } });
        if (!owner) throw new ApiError(404, "OWNER_PROFILE_NOT_FOUND", "Chua co ho so chu xe");
        const wallet = await tx.ownerWallet.upsert({
          where: { ownerId: owner.id },
          create: { ownerId: owner.id },
          update: {}
        });
        const reserved = await tx.ownerWallet.updateMany({
          where: { id: wallet.id, availableBalance: { gte: input.amount } },
          data: {
            availableBalance: { decrement: input.amount },
            heldBalance: { increment: input.amount }
          }
        });
        if (!reserved.count) {
          throw new ApiError(422, "WITHDRAWAL_INSUFFICIENT_BALANCE", "Số dư khả dụng không đủ.");
        }
        await ownerLedger(tx, {
          walletId: wallet.id,
          amount: 0,
          availableDelta: -input.amount,
          heldDelta: input.amount,
          type: "HOLD",
          description: "Hold funds for owner withdrawal"
        });
        const request = await tx.withdrawalRequest.create({
          data: { payeeType: "OWNER", ownerId: owner.id, ...input }
        });
        await writeFinancialAudit(tx, {
          actorId: userId,
          action: "WITHDRAWAL_REQUESTED",
          entityType: "WITHDRAWAL",
          entityId: request.id,
          metadata: { payeeType, amount: input.amount, ownerId: owner.id }
        });
        return request;
      }

      const driver = await tx.driverProfile.findUnique({ where: { userId } });
      if (!driver) throw new ApiError(404, "DRIVER_PROFILE_NOT_FOUND", "Chua co ho so tai xe");
      const wallet = await tx.driverWallet.upsert({
        where: { driverId: driver.id },
        create: { driverId: driver.id },
        update: {}
      });
      const reserved = await tx.driverWallet.updateMany({
        where: { id: wallet.id, availableBalance: { gte: input.amount } },
        data: {
          availableBalance: { decrement: input.amount },
          heldBalance: { increment: input.amount }
        }
      });
      if (!reserved.count) {
        throw new ApiError(422, "WITHDRAWAL_INSUFFICIENT_BALANCE", "Số dư khả dụng không đủ.");
      }
      await driverLedger(tx, {
        walletId: wallet.id,
        amount: 0,
        availableDelta: -input.amount,
        heldDelta: input.amount,
        type: "HOLD",
        description: "Hold funds for driver withdrawal"
      });
      const request = await tx.withdrawalRequest.create({
        data: { payeeType: "DRIVER", driverId: driver.id, ...input }
      });
      await writeFinancialAudit(tx, {
        actorId: userId,
        action: "WITHDRAWAL_REQUESTED",
        entityType: "WITHDRAWAL",
        entityId: request.id,
        metadata: { payeeType, amount: input.amount, driverId: driver.id }
      });
      return request;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function listWithdrawals(query: {
  search?: string;
  status?: "PENDING" | "APPROVED" | "REJECTED";
  page: number;
  limit: number;
}) {
  const search = query.search?.trim();
  const where: Prisma.WithdrawalRequestWhereInput = {
    AND: [
      query.status ? { status: query.status } : {},
      search
        ? {
            OR: [
              { accountName: { contains: search } },
              { accountNumber: { contains: search } },
              { bankCode: { contains: search } },
              {
                owner: {
                  OR: [
                    { businessName: { contains: search } },
                    { user: { OR: [{ fullName: { contains: search } }, { phone: { contains: search } }] } }
                  ]
                }
              },
              {
                driver: {
                  user: { OR: [{ fullName: { contains: search } }, { phone: { contains: search } }] }
                }
              }
            ]
          }
        : {}
    ]
  };
  const [items, total] = await Promise.all([
    prisma.withdrawalRequest.findMany({
      where,
      include: {
        owner: { include: { user: { select: { id: true, fullName: true, phone: true } }, wallet: true } },
        driver: { include: { user: { select: { id: true, fullName: true, phone: true } }, wallet: true } }
      },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.limit,
      take: query.limit
    }),
    prisma.withdrawalRequest.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function reviewWithdrawal(id: string, actorId: string, approve: boolean, reason?: string) {
  return prisma.$transaction(
    async (tx) => {
      const request = await tx.withdrawalRequest.findUnique({ where: { id } });
      if (!request) throw new ApiError(404, "WITHDRAWAL_NOT_FOUND", "Không tìm thấy yêu cầu rút tiền.");
      if (request.status !== "PENDING") {
        throw new ApiError(
          409,
          "WITHDRAWAL_ALREADY_REVIEWED",
          "Yêu cầu đã được xử lý. Vui lòng làm mới danh sách."
        );
      }
      const claimed = await tx.withdrawalRequest.updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: approve ? "APPROVED" : "REJECTED",
          rejectionReason: approve ? null : reason,
          reviewedById: actorId,
          reviewedAt: new Date()
        }
      });
      if (!claimed.count)
        throw new ApiError(
          409,
          "WITHDRAWAL_ALREADY_REVIEWED",
          "Yêu cầu đã được xử lý. Vui lòng làm mới danh sách."
        );
      const amount = Number(request.amount);

      if (request.payeeType === "OWNER" && request.ownerId) {
        const wallet = await tx.ownerWallet.findUniqueOrThrow({ where: { ownerId: request.ownerId } });
        if (Number(wallet.heldBalance) < amount) {
          throw new ApiError(
            409,
            "WITHDRAWAL_BALANCE_CHANGED",
            "Số tiền đang giữ đã thay đổi. Vui lòng kiểm tra lại ví."
          );
        }
        if (approve) {
          await tx.ownerWallet.update({
            where: { id: wallet.id },
            data: { heldBalance: { decrement: amount } }
          });
          await ownerLedger(tx, {
            walletId: wallet.id,
            amount: -amount,
            heldDelta: -amount,
            type: "WITHDRAWAL",
            description: `Owner withdrawal approved ${id}`
          });
        } else {
          await tx.ownerWallet.update({
            where: { id: wallet.id },
            data: {
              heldBalance: { decrement: amount },
              availableBalance: { increment: amount }
            }
          });
          await ownerLedger(tx, {
            walletId: wallet.id,
            amount: 0,
            availableDelta: amount,
            heldDelta: -amount,
            type: "RELEASE",
            description: `Owner withdrawal released ${id}`
          });
        }
      } else if (request.driverId) {
        const wallet = await tx.driverWallet.findUniqueOrThrow({ where: { driverId: request.driverId } });
        if (Number(wallet.heldBalance) < amount) {
          throw new ApiError(
            409,
            "WITHDRAWAL_BALANCE_CHANGED",
            "Số tiền đang giữ đã thay đổi. Vui lòng kiểm tra lại ví."
          );
        }
        if (approve) {
          await tx.driverWallet.update({
            where: { id: wallet.id },
            data: { heldBalance: { decrement: amount } }
          });
          await driverLedger(tx, {
            walletId: wallet.id,
            amount: -amount,
            heldDelta: -amount,
            type: "WITHDRAWAL",
            description: `Driver withdrawal approved ${id}`
          });
        } else {
          await tx.driverWallet.update({
            where: { id: wallet.id },
            data: {
              heldBalance: { decrement: amount },
              availableBalance: { increment: amount }
            }
          });
          await driverLedger(tx, {
            walletId: wallet.id,
            amount: 0,
            availableDelta: amount,
            heldDelta: -amount,
            type: "RELEASE",
            description: `Driver withdrawal released ${id}`
          });
        }
      }

      const reviewed = await tx.withdrawalRequest.findUniqueOrThrow({ where: { id } });
      await writeFinancialAudit(tx, {
        actorId,
        action: approve ? "WITHDRAWAL_APPROVED" : "WITHDRAWAL_REJECTED",
        entityType: "WITHDRAWAL",
        entityId: id,
        metadata: approve ? { amount } : { amount, reason }
      });
      return reviewed;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function listRefunds(query: {
  search?: string;
  status?: RefundStatus;
  page: number;
  limit: number;
}) {
  const search = query.search?.trim();
  const where: Prisma.RefundRequestWhereInput = {
    AND: [
      query.status ? { status: query.status } : {},
      search
        ? {
            OR: [
              { reason: { contains: search } },
              {
                payment: {
                  OR: [
                    { rental: { bookingCode: { contains: search } } },
                    {
                      customer: { OR: [{ fullName: { contains: search } }, { phone: { contains: search } }] }
                    }
                  ]
                }
              }
            ]
          }
        : {}
    ]
  };
  const [items, total] = await Promise.all([
    prisma.refundRequest.findMany({
      where,
      include: {
        payment: {
          include: { rental: true, customer: { select: { id: true, fullName: true, phone: true } } }
        }
      },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.limit,
      take: query.limit
    }),
    prisma.refundRequest.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function reviewRefund(id: string, actorId: string, approve: boolean, reason?: string) {
  const reviewed = await prisma.$transaction(
    async (tx) => {
      const request = await tx.refundRequest.findUnique({
        where: { id },
        include: { payment: true }
      });
      if (!request) throw new ApiError(404, "REFUND_NOT_FOUND", "Không tìm thấy yêu cầu hoàn tiền.");
      if (request.status !== "PENDING") {
        throw new ApiError(409, "REFUND_ALREADY_REVIEWED", "Yêu cầu hoàn tiền đã được xử lý.");
      }
      const claimed = await tx.refundRequest.updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: approve ? "APPROVED" : "REJECTED",
          reviewedById: actorId,
          reviewedAt: new Date(),
          rejectionReason: approve ? null : reason
        }
      });
      if (!claimed.count)
        throw new ApiError(
          409,
          "REFUND_ALREADY_REVIEWED",
          "Yêu cầu đã được xử lý. Vui lòng làm mới danh sách."
        );
      const amount = Number(request.amount);
      if (approve) {
        const wallet = await tx.customerWallet.upsert({
          where: { userId: request.customerId },
          create: { userId: request.customerId },
          update: {}
        });
        if (Number(wallet.pendingSettlement) < amount) {
          throw new ApiError(
            409,
            "REFUND_PENDING_BALANCE_CHANGED",
            "Số dư chờ hoàn không khớp. Vui lòng kiểm tra lại ví."
          );
        }
        await tx.customerWallet.update({
          where: { id: wallet.id },
          data: {
            availableBalance: { increment: amount },
            pendingSettlement: { decrement: amount }
          }
        });
        await customerLedger(tx, {
          walletId: wallet.id,
          rentalId: request.rentalId,
          amount,
          availableDelta: amount,
          pendingSettlementDelta: -amount,
          type: "REFUND",
          description: `Đã hoàn vào ví ${id}`
        });
        const newRefunded = Number(request.payment.refundedAmount) + amount;
        const otherPending = await tx.refundRequest.count({
          where: { paymentId: request.paymentId, status: "PENDING", id: { not: id } }
        });
        await tx.payment.update({
          where: { id: request.paymentId },
          data: {
            refundedAmount: { increment: amount },
            status: paymentStatusAfterRefund(request.payment, newRefunded, otherPending > 0)
          }
        });
      } else {
        const wallet = await tx.customerWallet.findUniqueOrThrow({ where: { userId: request.customerId } });
        if (Number(wallet.pendingSettlement) < amount) {
          throw new ApiError(
            409,
            "REFUND_PENDING_BALANCE_CHANGED",
            "Số dư chờ hoàn không khớp. Vui lòng kiểm tra lại ví."
          );
        }
        await tx.customerWallet.update({
          where: { id: wallet.id },
          data: { pendingSettlement: { decrement: amount } }
        });
        await customerLedger(tx, {
          walletId: wallet.id,
          rentalId: request.rentalId,
          amount: 0,
          pendingSettlementDelta: -amount,
          type: "RELEASE",
          description: `Từ chối hoàn tiền ${id}`
        });
        const otherPending = await tx.refundRequest.count({
          where: { paymentId: request.paymentId, status: "PENDING", id: { not: id } }
        });
        if (!otherPending) {
          await tx.payment.update({
            where: { id: request.paymentId },
            data: {
              status: paymentStatusAfterRefund(request.payment, Number(request.payment.refundedAmount), false)
            }
          });
        }
      }
      await writeFinancialAudit(tx, {
        actorId,
        action: approve ? "REFUND_APPROVED" : "REFUND_REJECTED",
        entityType: "REFUND_REQUEST",
        entityId: id,
        metadata: approve ? { amount, paymentId: request.paymentId } : { amount, reason }
      });
      return tx.refundRequest.findUniqueOrThrow({ where: { id }, include: { payment: true } });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
  emitToUser(reviewed.customerId, "payment.updated", { rentalId: reviewed.rentalId });
  emitAdmin();
  return reviewed;
}
