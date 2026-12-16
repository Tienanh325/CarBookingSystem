import { expect, it } from "vitest";
import { providerRows } from "../src/modules/payments/provider-rows";
const row = {
  transactionId: "test-1",
  reference: "TOPUP001",
  amount: 50000,
  paidAt: "2026-12-16T08:00:00+07:00"
};
it("validates the whole provider response before ingesting any payment", () => {
  expect(providerRows([row])).toEqual([row]);
  expect(providerRows({ transactions: [row] })).toEqual([row]);
  for (const invalid of [
    { amount: -1 },
    { amount: 1.2 },
    { reference: "a".repeat(51) },
    { amount: "50000" },
    { transactionId: " " },
    { reference: null },
    { paidAt: "bad" }
  ])
    expect(() => providerRows([row, { ...row, ...invalid }])).toThrow("payload is invalid");
});
