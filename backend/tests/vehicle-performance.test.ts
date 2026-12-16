import { it, expect } from "vitest";
import { performance, performanceQuery, csvField } from "../src/modules/admin/vehicle-performance";

it("calculates profit with exact decimal costs and negative margins", () => {
  expect(
    performance({ trips: 2, gmv: 500, revenue: 100, subsidy: 0.1, refunds: 0.2, expenses: 101 })
  ).toMatchObject({ profit: -1.3, margin: -1.3 });
});
it("reports losses for idle vehicles without inventing a margin", () => {
  expect(performance({ trips: 0, gmv: 0, revenue: 0, subsidy: 0, refunds: 0, expenses: 25 })).toMatchObject({
    profit: -25,
    margin: null
  });
});
it("escapes spreadsheet formulas and quotes without altering numeric losses", () => {
  expect(csvField(" =1+1")).toBe('"\' =1+1"');
  expect(csvField('A,"B"')).toBe('"A,""B"""');
  expect(csvField(-15)).toBe("-15");
});
it("rejects mismatched periods and invalid filters", () => {
  for (const q of [
    { period: "day", date: "2026-12" },
    { period: "month", date: "2026-12-01" },
    { period: "month", date: "2026-12", page: 0 },
    { period: "month", date: "2026-12", ownership: "other" }
  ])
    expect(performanceQuery.safeParse(q).success).toBe(false);
});
