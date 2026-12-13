import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, txMock } = vi.hoisted(() => {
  const tx = {
    fuelPrice: { create: vi.fn(), update: vi.fn() },
    supplyEntry: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    operatingExpense: { create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
    auditLog: { create: vi.fn() }
  };
  return {
    txMock: tx,
    prismaMock: {
      fuelPrice: { findMany: vi.fn(), findUnique: vi.fn() },
      supplyEntry: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), aggregate: vi.fn() },
      $transaction: vi.fn(async (cb: (client: typeof tx) => unknown) => cb(tx))
    }
  };
});

vi.mock("../src/config/prisma", () => ({ prisma: prismaMock }));
vi.mock("../src/realtime/socket", () => ({ emitAdmin: vi.fn() }));

import {
  createFuelPrice,
  createSupplyEntry,
  deleteSupplyEntry
} from "../src/modules/admin/fuel-supplies.service";

describe("fuel prices and supply entries service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates fuel price and logs audit", async () => {
    prismaMock.fuelPrice.findUnique.mockResolvedValue(null);
    txMock.fuelPrice.create.mockResolvedValue({
      id: "fp-1",
      fuelType: "GASOLINE",
      label: "Xăng RON 95",
      unit: "Lít",
      marketUnitPrice: 21500,
      shortageFeePerPctCar: 15000,
      shortageFeePerPctMotorbike: 3000,
      isActive: true
    });

    const row = await createFuelPrice(
      {
        fuelType: "GASOLINE",
        label: "Xăng RON 95",
        unit: "Lít",
        marketUnitPrice: 21500,
        shortageFeePerPctCar: 15000,
        shortageFeePerPctMotorbike: 3000,
        isActive: true
      },
      "admin-1"
    );

    expect(row.fuelType).toBe("GASOLINE");
    expect(txMock.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("computes totalCost and syncs supply entry to OperatingExpense", async () => {
    txMock.operatingExpense.create.mockResolvedValue({ id: "exp-1" });
    txMock.supplyEntry.create.mockResolvedValue({
      id: "sup-1",
      category: "FUEL",
      itemName: "Xăng RON 95",
      unit: "Lít",
      quantity: 40,
      unitPrice: 21500,
      totalCost: 860000,
      operatingExpenseId: "exp-1"
    });

    const entry = await createSupplyEntry(
      {
        category: "FUEL",
        fuelType: "GASOLINE",
        itemName: "Xăng RON 95",
        unit: "Lít",
        quantity: 40,
        unitPrice: 21500,
        syncToOperatingExpense: true
      },
      "admin-1"
    );

    expect(txMock.operatingExpense.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: "FUEL_AND_ENERGY",
          amount: 860000
        })
      })
    );
    expect(Number(entry.totalCost)).toBe(860000);
  });

  it("deletes linked OperatingExpense when deleting supply entry", async () => {
    txMock.supplyEntry.findUnique.mockResolvedValue({
      id: "sup-1",
      operatingExpenseId: "exp-1"
    });

    const result = await deleteSupplyEntry("sup-1", "admin-1");
    expect(result).toEqual({ deleted: true });
    expect(txMock.supplyEntry.delete).toHaveBeenCalledWith({ where: { id: "sup-1" } });
    expect(txMock.operatingExpense.deleteMany).toHaveBeenCalledWith({ where: { id: "exp-1" } });
  });
});
