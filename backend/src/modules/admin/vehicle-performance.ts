import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { asyncHandler } from "../../utils/async-handler";
import { ok } from "../../utils/response";
import { reportWindow } from "./finance-report.service";
import { financeReportSchema } from "./admin.schemas";

export const performanceQuery = financeReportSchema
  .extend({
    search: z.string().trim().max(80).default(""),
    ownership: z.enum(["ALL", "PLATFORM", "PARTNER"]).default("ALL"),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    format: z.enum(["json", "csv"]).default("json")
  })
  .refine((q) => q.date.length === (q.period === "day" ? 10 : 7));
type Query = z.infer<typeof performanceQuery>;
const zero = () => ({ trips: 0, gmv: 0, revenue: 0, subsidy: 0, refunds: 0, expenses: 0 });
type Metrics = ReturnType<typeof zero>;
export function performance(m: Metrics) {
  const profit = new Prisma.Decimal(m.revenue).minus(m.subsidy).minus(m.refunds).minus(m.expenses);
  return {
    ...m,
    profit: profit.toNumber(),
    margin: m.revenue ? profit.times(100).div(m.revenue).toDecimalPlaces(2).toNumber() : null
  };
}
export function csvField(value: number | string | null) {
  if (typeof value !== "string") return String(value ?? "");
  const safe = /^[=+@-]/.test(value.trimStart()) || value.charCodeAt(0) < 32 ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
async function report(q: Query) {
  const { start, end, key } = reportWindow(q.period, q.date);
  // Aggregate each ledger independently to avoid multiplying refunds by expense rows.
  const [vehicles, bookings, costs, refunds] = await prisma.$transaction(
    async (tx) =>
      Promise.all([
        tx.vehicle.findMany({
          select: { id: true, brand: true, model: true, plateNumber: true, ownershipType: true },
          where: {
            ownershipType: q.ownership === "ALL" ? undefined : q.ownership,
            OR: [
              { plateNumber: { contains: q.search } },
              { brand: { contains: q.search } },
              { model: { contains: q.search } }
            ]
          }
        }),
        tx.$queryRaw<
          {
            id: string | null;
            trips: bigint;
            gmv: Prisma.Decimal;
            revenue: Prisma.Decimal;
            subsidy: Prisma.Decimal;
          }[]
        >`
      SELECT COALESCE(l.vehicle_id,b.vehicle_id) id,COUNT(DISTINCT b.id) trips,
        SUM(COALESCE(l.rental_amount+l.extra_amount,b.final_total)) gmv,
        SUM(COALESCE(l.revenue,b.platform_net_revenue)) revenue,
        SUM(COALESCE(l.subsidy,b.promo_platform_cost)) subsidy
      FROM rental_bookings b LEFT JOIN rental_legs l ON l.rental_id=b.id
      WHERE b.status='COMPLETED' AND b.completed_at>=${start} AND b.completed_at<${end}
      GROUP BY COALESCE(l.vehicle_id,b.vehicle_id)`,
        tx.$queryRaw<{ id: string | null; expenses: Prisma.Decimal }[]>`
      SELECT COALESCE(e.vehicle_id,b.vehicle_id) id,SUM(e.amount) expenses
      FROM operating_expenses e LEFT JOIN rental_bookings b ON b.id=e.rental_id
      WHERE e.incurred_at>=${start} AND e.incurred_at<${end} AND e.category<>'PROMO_SUBSIDY'
      GROUP BY COALESCE(e.vehicle_id,b.vehicle_id)`,
        tx.$queryRaw<{ id: string | null; refunds: Prisma.Decimal }[]>`
      SELECT b.vehicle_id id,SUM(t.amount) refunds
      FROM customer_wallet_transactions t LEFT JOIN rental_bookings b ON b.id=t.rental_id
      WHERE t.type='REFUND' AND t.status='COMPLETED' AND t.created_at>=${start} AND t.created_at<${end}
      GROUP BY b.vehicle_id`
      ]),
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
  );
  const metrics = new Map<string | null, Metrics>();
  for (const b of bookings)
    metrics.set(b.id, {
      ...zero(),
      trips: Number(b.trips),
      gmv: Number(b.gmv),
      revenue: Number(b.revenue),
      subsidy: Number(b.subsidy)
    });
  for (const e of costs)
    metrics.set(e.id, { ...(metrics.get(e.id) ?? zero()), expenses: Number(e.expenses) });
  for (const r of refunds)
    metrics.set(r.id, { ...(metrics.get(r.id) ?? zero()), refunds: Number(r.refunds) });
  const total = zero();
  const rows = vehicles
    .map((v) => {
      const m = metrics.get(v.id) ?? zero();
      for (const k of Object.keys(total) as (keyof Metrics)[])
        total[k] = new Prisma.Decimal(total[k]).plus(m[k]).toNumber();
      return { ...v, ...performance(m) };
    })
    .sort((a, b) => b.profit - a.profit || a.id.localeCompare(b.id));
  return {
    key,
    rows,
    summary: performance(total),
    unassigned: !q.search && q.ownership === "ALL" ? performance(metrics.get(null) ?? zero()) : null
  };
}
export const vehiclePerformance = asyncHandler(async (req, res) => {
  const q = req.query as unknown as Query;
  const { rows, ...data } = await report(q);
  res.setHeader("Cache-Control", "private, no-store");
  if (q.format === "csv") {
    const columns = [
      "period",
      "plate",
      "vehicle",
      "ownership",
      "trips",
      "gmv",
      "platform_net",
      "subsidy",
      "refunds",
      "expenses",
      "profit",
      "margin_percent"
    ];
    const line = (plate: string, name: string, owner: string, m: ReturnType<typeof performance>) =>
      [
        data.key,
        plate,
        name,
        owner,
        m.trips,
        m.gmv,
        m.revenue,
        m.subsidy,
        m.refunds,
        m.expenses,
        m.profit,
        m.margin
      ]
        .map(csvField)
        .join(",");
    const lines = rows.map((v) => line(v.plateNumber, v.brand + " " + v.model, v.ownershipType, v));
    if (data.unassigned) lines.push(line("", "Chưa phân bổ", "UNASSIGNED", data.unassigned));
    await prisma.auditLog.create({
      data: {
        actorId: req.auth!.userId,
        action: "VEHICLE_PERFORMANCE_EXPORTED",
        entityType: "REPORT",
        metadata: { period: data.key, ownership: q.ownership, count: rows.length, search: q.search }
      }
    });
    res
      .attachment("gorent-vehicles-" + data.key + ".csv")
      .type("text/csv")
      .send("\uFEFF" + [columns.join(","), ...lines].join("\r\n") + "\r\n");
    return;
  }
  const limit = 20;
  const page = Math.min(q.page, Math.max(1, Math.ceil(rows.length / limit)));
  res.json(
    ok({ ...data, total: rows.length, page, limit, items: rows.slice((page - 1) * limit, page * limit) })
  );
});
