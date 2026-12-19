import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { writeFinancialAudit } from "../wallets/finance-audit";
import { computePlatformProfitSummary, financialTotals, type MoneyValue } from "./financial-metrics";

export function reportWindow(period: "day" | "month", date: string) {
  const key = period === "day" ? date : date.slice(0, 7);
  const match = key.match(period === "day" ? /^(\d{4})-(\d{2})-(\d{2})$/ : /^(\d{4})-(\d{2})$/);
  if (!match) throw new ApiError(422, "REPORT_DATE_INVALID", "Ngày báo cáo không hợp lệ.");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = period === "day" ? Number(match[3]) : 1;
  if (month < 1 || month > 12) {
    throw new ApiError(422, "REPORT_DATE_INVALID", "Ngày báo cáo không hợp lệ.");
  }
  const start = new Date(
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T00:00:00+07:00`
  );
  if (Number.isNaN(start.getTime())) {
    throw new ApiError(422, "REPORT_DATE_INVALID", "Ngày báo cáo không hợp lệ.");
  }
  const normalizedKey = new Date(start.getTime() + 7 * 60 * 60_000).toISOString().slice(0, 10);
  if (period === "day" && normalizedKey !== key) {
    throw new ApiError(422, "REPORT_DATE_INVALID", "Ngày báo cáo không hợp lệ.");
  }
  const end =
    period === "day"
      ? new Date(start.getTime() + 24 * 60 * 60_000)
      : new Date(
          `${year + (month === 12 ? 1 : 0)}-${String((month % 12) + 1).padStart(2, "0")}-01T00:00:00+07:00`
        );
  return { key, start, end };
}

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function revenueCsvRows(input: {
  capturedAmount: MoneyValue;
  capturedCount: number;
  refundedAmount: MoneyValue;
  refundedCount: number;
}) {
  const totals = financialTotals(input.capturedAmount, input.refundedAmount);
  return [
    ["GROSS_REVENUE", totals.grossRevenue, input.capturedCount],
    ["REFUNDED_REVENUE", totals.refundedRevenue, input.refundedCount],
    ["NET_REVENUE", totals.netRevenue, input.capturedCount]
  ] as const;
}

export async function financeCsvReport(actorId: string, query: { period: "day" | "month"; date: string }) {
  const { key, start, end } = reportWindow(query.period, query.date);
  const paidStatuses = ["PAID", "PARTIALLY_PAID", "REFUND_PENDING", "REFUNDED"] as const;
  const [
    rentalAgg,
    commissionOwner,
    commissionDriver,
    cash,
    topUps,
    refunds,
    withdrawals,
    withholdings,
    expenses,
    walletDepositHeld
  ] = await Promise.all([
    prisma.rentalBooking.aggregate({
      where: { status: "COMPLETED", completedAt: { gte: start, lt: end } },
      _sum: {
        finalTotal: true,
        platformGrossRevenue: true,
        platformNetRevenue: true,
        promoPlatformCost: true,
        depositDeductedAmount: true,
        depositRefundedAmount: true
      },
      _count: true
    }),
    prisma.ownerWalletTransaction.aggregate({
      where: { type: "COMMISSION", status: "COMPLETED", createdAt: { gte: start, lt: end } },
      _sum: { amount: true },
      _count: true
    }),
    prisma.walletTransaction.aggregate({
      where: { type: "COMMISSION", status: "COMPLETED", createdAt: { gte: start, lt: end } },
      _sum: { amount: true },
      _count: true
    }),
    prisma.payment.aggregate({
      where: { method: "CASH", status: { in: [...paidStatuses] }, paidAt: { gte: start, lt: end } },
      _sum: { capturedAmount: true },
      _count: true
    }),
    prisma.customerWalletTransaction.aggregate({
      where: { type: "TOP_UP", status: "COMPLETED", createdAt: { gte: start, lt: end } },
      _sum: { amount: true },
      _count: true
    }),
    prisma.customerWalletTransaction.aggregate({
      where: { type: "REFUND", status: "COMPLETED", createdAt: { gte: start, lt: end } },
      _sum: { amount: true },
      _count: true
    }),
    prisma.withdrawalRequest.aggregate({
      where: { status: "APPROVED", reviewedAt: { gte: start, lt: end } },
      _sum: { amount: true },
      _count: true
    }),
    prisma.taxWithholding.aggregate({
      where: { createdAt: { gte: start, lt: end } },
      _sum: { taxAmount: true },
      _count: true
    }),
    prisma.operatingExpense.aggregate({
      where: { incurredAt: { gte: start, lt: end }, category: { not: "PROMO_SUBSIDY" } },
      _sum: { amount: true },
      _count: true
    }),
    prisma.customerWallet.aggregate({ _sum: { heldBalance: true } })
  ]);

  const profit = computePlatformProfitSummary({
    gmv: rentalAgg._sum.finalTotal,
    depositHeld: walletDepositHeld._sum.heldBalance,
    platformGrossRevenue: rentalAgg._sum.platformGrossRevenue,
    platformNetRevenue: rentalAgg._sum.platformNetRevenue,
    refundedRevenue: refunds._sum.amount,
    withholdingTaxAmount: withholdings._sum.taxAmount,
    operatingExpenses: expenses._sum.amount,
    promoSubsidyCost: rentalAgg._sum.promoPlatformCost
  });

  const commissionTotal =
    Math.abs(Number(commissionOwner._sum.amount ?? 0)) + Math.abs(Number(commissionDriver._sum.amount ?? 0));

  const rows = [
    ["GMV", profit.gmv, rentalAgg._count],
    ["DEPOSIT_HELD", profit.depositHeld, 0],
    ["DEPOSIT_DEDUCTED", Number(rentalAgg._sum.depositDeductedAmount ?? 0), rentalAgg._count],
    ["DEPOSIT_REFUNDED", Number(rentalAgg._sum.depositRefundedAmount ?? 0), rentalAgg._count],
    ["PLATFORM_GROSS_REVENUE", profit.platformGrossRevenue, rentalAgg._count],
    ["OUTPUT_VAT", profit.outputVatAmount, rentalAgg._count],
    ["PLATFORM_NET_REVENUE", profit.platformNetRevenue, rentalAgg._count],
    ["REFUNDED_REVENUE", profit.refundedRevenue, refunds._count],
    ["PLATFORM_COMMISSION", commissionTotal, commissionOwner._count + commissionDriver._count],
    ["WITHHOLDING_TAX", profit.withholdingTaxAmount, withholdings._count],
    ["OPERATING_EXPENSES", profit.operatingExpenses, expenses._count],
    ["PROMO_SUBSIDY", profit.promoSubsidyCost, rentalAgg._count],
    ["NET_PROFIT", profit.netOperatingProfit, rentalAgg._count],
    ["CASH_COLLECTION", Number(cash._sum.capturedAmount ?? 0), cash._count],
    ["WALLET_TOP_UP", Number(topUps._sum.amount ?? 0), topUps._count],
    ["WITHDRAWAL", Number(withdrawals._sum.amount ?? 0), withdrawals._count]
  ] as const;

  await prisma.$transaction(async (tx) => {
    await writeFinancialAudit(tx, {
      actorId,
      action: "FINANCE_REPORT_EXPORTED",
      entityType: "FINANCE_REPORT",
      entityId: `${query.period}:${key}`,
      metadata: { period: query.period, start: start.toISOString(), end: end.toISOString() }
    });
  });

  const header = ["period", "start", "end", "metric", "amount", "count", "currency"];
  const lines = [
    header,
    ...rows.map(([metric, amount, count]) => [
      query.period,
      start.toISOString(),
      end.toISOString(),
      metric,
      amount,
      count,
      "VND"
    ])
  ];
  return {
    filename: `gorent-finance-${query.period}-${key}.csv`,
    csv: `\uFEFF${lines.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`
  };
}
