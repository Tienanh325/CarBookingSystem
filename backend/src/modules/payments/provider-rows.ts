import { z } from "zod";
const rows = z.array(
  z.object({
    transactionId: z.string().trim().min(1).max(191),
    reference: z.string().trim().min(1).max(50),
    amount: z.number().int().positive().max(9999999999),
    paidAt: z.string().refine((v) => /(Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v)))
  })
);
export function providerRows(value: unknown) {
  const parsed = rows.safeParse(
    value && typeof value === "object" && "transactions" in value ? value.transactions : value
  );
  if (!parsed.success) throw new Error("Provider reconciliation payload is invalid");
  return parsed.data;
}
