import { Prisma } from "@prisma/client";

export type MoneyValue = Prisma.Decimal | number | string | null | undefined;

export type FinancialTotals = {
  grossRevenue: number;
  refundedRevenue: number;
  netRevenue: number;
};

export type PlatformProfitSummary = {
  gmv: number;
  depositHeld: number;
  platformGrossRevenue: number;
  outputVatAmount: number;
  platformNetRevenue: number;
  refundedRevenue: number;
  withholdingTaxAmount: number;
  operatingExpenses: number;
  promoSubsidyCost: number;
  netOperatingProfit: number;
};

function nonNegativeMoney(value: MoneyValue, field: string) {
  const amount = new Prisma.Decimal(value ?? 0);
  if (!amount.isFinite() || amount.isNegative()) {
    throw new RangeError(`${field} must be a finite non-negative amount`);
  }
  return amount;
}

export function financialTotals(capturedAmount: MoneyValue, refundedAmount: MoneyValue): FinancialTotals {
  const gross = nonNegativeMoney(capturedAmount, "capturedAmount");
  const refunds = nonNegativeMoney(refundedAmount, "refundedAmount");

  return {
    grossRevenue: gross.toNumber(),
    refundedRevenue: refunds.toNumber(),
    netRevenue: gross.minus(refunds).toNumber()
  };
}

export function aggregateFinancialTotals(
  entries: Iterable<{ capturedAmount?: MoneyValue; refundedAmount?: MoneyValue }>
): FinancialTotals {
  let gross = new Prisma.Decimal(0);
  let refunds = new Prisma.Decimal(0);

  for (const entry of entries) {
    gross = gross.plus(nonNegativeMoney(entry.capturedAmount, "capturedAmount"));
    refunds = refunds.plus(nonNegativeMoney(entry.refundedAmount, "refundedAmount"));
  }

  return financialTotals(gross, refunds);
}

export function computePlatformProfitSummary(input: {
  gmv: MoneyValue;
  depositHeld: MoneyValue;
  platformGrossRevenue: MoneyValue;
  platformNetRevenue: MoneyValue;
  refundedRevenue: MoneyValue;
  withholdingTaxAmount: MoneyValue;
  operatingExpenses: MoneyValue;
  promoSubsidyCost: MoneyValue;
}): PlatformProfitSummary {
  const gmv = nonNegativeMoney(input.gmv, "gmv");
  const depositHeld = nonNegativeMoney(input.depositHeld, "depositHeld");
  const grossRev = nonNegativeMoney(input.platformGrossRevenue, "platformGrossRevenue");
  const netRev = nonNegativeMoney(input.platformNetRevenue, "platformNetRevenue");
  const refunds = nonNegativeMoney(input.refundedRevenue, "refundedRevenue");
  const withholdingTax = nonNegativeMoney(input.withholdingTaxAmount, "withholdingTaxAmount");
  const opExpenses = nonNegativeMoney(input.operatingExpenses, "operatingExpenses");
  const promoCost = nonNegativeMoney(input.promoSubsidyCost, "promoSubsidyCost");
  const outputVat = grossRev.minus(netRev);
  const netProfit = netRev.minus(refunds).minus(opExpenses).minus(promoCost);

  return {
    gmv: gmv.toNumber(),
    depositHeld: depositHeld.toNumber(),
    platformGrossRevenue: grossRev.toNumber(),
    outputVatAmount: Math.max(0, outputVat.toNumber()),
    platformNetRevenue: netRev.toNumber(),
    refundedRevenue: refunds.toNumber(),
    withholdingTaxAmount: withholdingTax.toNumber(),
    operatingExpenses: opExpenses.toNumber(),
    promoSubsidyCost: promoCost.toNumber(),
    netOperatingProfit: netProfit.toNumber()
  };
}
