import { FuelType, OperatingExpenseCategory, Prisma, SupplyCategory } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { emitAdmin } from "../../realtime/socket";
import { ApiError } from "../../utils/api-error";

function mapSupplyCategoryToExpenseCategory(category: SupplyCategory): OperatingExpenseCategory {
  switch (category) {
    case "FUEL":
    case "ELECTRIC_CHARGING":
      return OperatingExpenseCategory.FUEL_AND_ENERGY;
    case "CLEANING_SUPPLY":
      return OperatingExpenseCategory.VEHICLE_CLEANING;
    case "SPARE_PARTS":
      return OperatingExpenseCategory.VEHICLE_REPAIR;
    case "LUBRICANT":
      return OperatingExpenseCategory.VEHICLE_MAINTENANCE;
    default:
      return OperatingExpenseCategory.OTHER;
  }
}

function buildSupplyExpenseDescription(input: {
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}) {
  const formattedPrice = new Intl.NumberFormat("vi-VN").format(input.unitPrice);
  return `Nhập nguyên/nhiên liệu: ${input.itemName} (${input.quantity} ${input.unit} × ${formattedPrice}đ)`;
}

export async function listFuelPrices() {
  return prisma.fuelPrice.findMany({
    include: {
      updatedBy: { select: { id: true, fullName: true, username: true } }
    },
    orderBy: { fuelType: "asc" }
  });
}

export async function createFuelPrice(
  input: {
    fuelType: FuelType;
    label: string;
    unit: string;
    marketUnitPrice: number;
    shortageFeePerPctCar: number;
    shortageFeePerPctMotorbike: number;
    note?: string | null;
    isActive: boolean;
  },
  actorId: string
) {
  const existing = await prisma.fuelPrice.findUnique({ where: { fuelType: input.fuelType } });
  if (existing) {
    throw new ApiError(409, "FUEL_PRICE_EXISTS", "Loại nhiên liệu này đã được cấu hình. Vui lòng cập nhật.");
  }
  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.fuelPrice.create({
      data: {
        fuelType: input.fuelType,
        label: input.label.trim(),
        unit: input.unit.trim(),
        marketUnitPrice: input.marketUnitPrice,
        shortageFeePerPctCar: input.shortageFeePerPctCar,
        shortageFeePerPctMotorbike: input.shortageFeePerPctMotorbike,
        note: input.note?.trim() || null,
        isActive: input.isActive,
        updatedById: actorId
      },
      include: { updatedBy: { select: { id: true, fullName: true, username: true } } }
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "FUEL_PRICE_CREATED",
        entityType: "FUEL_PRICE",
        entityId: row.id,
        metadata: {
          fuelType: row.fuelType,
          marketUnitPrice: Number(row.marketUnitPrice),
          shortageFeePerPctCar: Number(row.shortageFeePerPctCar),
          shortageFeePerPctMotorbike: Number(row.shortageFeePerPctMotorbike)
        }
      }
    });
    return row;
  });
  emitAdmin();
  return created;
}

export async function updateFuelPrice(
  id: string,
  input: {
    label?: string;
    unit?: string;
    marketUnitPrice?: number;
    shortageFeePerPctCar?: number;
    shortageFeePerPctMotorbike?: number;
    note?: string | null;
    isActive?: boolean;
  },
  actorId: string
) {
  const existing = await prisma.fuelPrice.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "FUEL_PRICE_NOT_FOUND", "Không tìm thấy bảng giá nhiên liệu");

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.fuelPrice.update({
      where: { id },
      data: {
        ...(input.label !== undefined ? { label: input.label.trim() } : {}),
        ...(input.unit !== undefined ? { unit: input.unit.trim() } : {}),
        ...(input.marketUnitPrice !== undefined ? { marketUnitPrice: input.marketUnitPrice } : {}),
        ...(input.shortageFeePerPctCar !== undefined
          ? { shortageFeePerPctCar: input.shortageFeePerPctCar }
          : {}),
        ...(input.shortageFeePerPctMotorbike !== undefined
          ? { shortageFeePerPctMotorbike: input.shortageFeePerPctMotorbike }
          : {}),
        ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedById: actorId
      },
      include: { updatedBy: { select: { id: true, fullName: true, username: true } } }
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "FUEL_PRICE_UPDATED",
        entityType: "FUEL_PRICE",
        entityId: row.id,
        metadata: {
          fuelType: row.fuelType,
          marketUnitPrice: Number(row.marketUnitPrice),
          shortageFeePerPctCar: Number(row.shortageFeePerPctCar),
          shortageFeePerPctMotorbike: Number(row.shortageFeePerPctMotorbike),
          isActive: row.isActive
        }
      }
    });
    return row;
  });
  emitAdmin();
  return updated;
}

export async function listSupplyEntries(query: {
  search?: string;
  category?: SupplyCategory;
  fuelType?: FuelType;
  vehicleId?: string;
  page: number;
  limit: number;
}) {
  const search = query.search?.trim();
  const where: Prisma.SupplyEntryWhereInput = {
    AND: [
      query.category ? { category: query.category } : {},
      query.fuelType ? { fuelType: query.fuelType } : {},
      query.vehicleId ? { vehicleId: query.vehicleId } : {},
      search
        ? {
            OR: [
              { itemName: { contains: search } },
              { supplier: { contains: search } },
              { note: { contains: search } },
              {
                vehicle: {
                  OR: [
                    { plateNumber: { contains: search } },
                    { brand: { contains: search } },
                    { model: { contains: search } }
                  ]
                }
              }
            ]
          }
        : {}
    ]
  };

  const skip = (query.page - 1) * query.limit;
  const [items, total, sum] = await Promise.all([
    prisma.supplyEntry.findMany({
      where,
      include: {
        vehicle: { select: { id: true, plateNumber: true, brand: true, model: true, ownershipType: true } },
        recordedBy: { select: { id: true, fullName: true, username: true } }
      },
      orderBy: [{ importedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: query.limit
    }),
    prisma.supplyEntry.count({ where }),
    prisma.supplyEntry.aggregate({ where, _sum: { totalCost: true, quantity: true } })
  ]);

  return {
    items,
    total,
    totalAmount: Number(sum._sum.totalCost ?? 0),
    totalQuantity: Number(sum._sum.quantity ?? 0),
    page: query.page,
    limit: query.limit
  };
}

export async function createSupplyEntry(
  input: {
    vehicleId?: string | null;
    category: SupplyCategory;
    fuelType?: FuelType | null;
    itemName: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    supplier?: string | null;
    importedAt?: Date;
    note?: string | null;
    syncToOperatingExpense: boolean;
  },
  actorId: string
) {
  const totalCost = Math.round(input.quantity * input.unitPrice);
  const importedAt = input.importedAt ?? new Date();

  const created = await prisma.$transaction(async (tx) => {
    let operatingExpenseId: string | null = null;
    if (input.syncToOperatingExpense && totalCost > 0) {
      const expense = await tx.operatingExpense.create({
        data: {
          vehicleId: input.vehicleId || null,
          category: mapSupplyCategoryToExpenseCategory(input.category),
          amount: totalCost,
          incurredAt: importedAt,
          description: buildSupplyExpenseDescription({
            itemName: input.itemName.trim(),
            quantity: input.quantity,
            unit: input.unit.trim(),
            unitPrice: input.unitPrice
          }),
          recordedById: actorId
        }
      });
      operatingExpenseId = expense.id;
    }

    const entry = await tx.supplyEntry.create({
      data: {
        vehicleId: input.vehicleId || null,
        operatingExpenseId,
        category: input.category,
        fuelType: input.fuelType ?? null,
        itemName: input.itemName.trim(),
        unit: input.unit.trim(),
        quantity: input.quantity,
        unitPrice: input.unitPrice,
        totalCost,
        supplier: input.supplier?.trim() || null,
        importedAt,
        note: input.note?.trim() || null,
        recordedById: actorId
      },
      include: {
        vehicle: { select: { id: true, plateNumber: true, brand: true, model: true, ownershipType: true } },
        recordedBy: { select: { id: true, fullName: true, username: true } }
      }
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: "SUPPLY_ENTRY_RECORDED",
        entityType: "SUPPLY_ENTRY",
        entityId: entry.id,
        metadata: {
          category: entry.category,
          itemName: entry.itemName,
          quantity: Number(entry.quantity),
          unitPrice: Number(entry.unitPrice),
          totalCost: Number(entry.totalCost),
          syncedExpense: Boolean(operatingExpenseId)
        }
      }
    });
    return entry;
  });

  emitAdmin();
  return created;
}

export async function updateSupplyEntry(
  id: string,
  input: {
    vehicleId?: string | null;
    category?: SupplyCategory;
    fuelType?: FuelType | null;
    itemName?: string;
    unit?: string;
    quantity?: number;
    unitPrice?: number;
    supplier?: string | null;
    importedAt?: Date;
    note?: string | null;
    syncToOperatingExpense?: boolean;
  },
  actorId: string
) {
  const existing = await prisma.supplyEntry.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "SUPPLY_ENTRY_NOT_FOUND", "Không tìm thấy phiếu nhập nguyên liệu");

  const nextVehicleId = input.vehicleId !== undefined ? input.vehicleId || null : existing.vehicleId;
  const nextCategory = input.category ?? existing.category;
  const nextFuelType = input.fuelType !== undefined ? input.fuelType : existing.fuelType;
  const nextItemName = input.itemName !== undefined ? input.itemName.trim() : existing.itemName;
  const nextUnit = input.unit !== undefined ? input.unit.trim() : existing.unit;
  const nextQuantity = input.quantity ?? Number(existing.quantity);
  const nextUnitPrice = input.unitPrice ?? Number(existing.unitPrice);
  const nextImportedAt = input.importedAt ?? existing.importedAt;
  const totalCost = Math.round(nextQuantity * nextUnitPrice);
  const shouldSync =
    input.syncToOperatingExpense !== undefined
      ? input.syncToOperatingExpense
      : Boolean(existing.operatingExpenseId);

  const updated = await prisma.$transaction(async (tx) => {
    let operatingExpenseId = existing.operatingExpenseId;
    const expenseData = {
      vehicleId: nextVehicleId,
      category: mapSupplyCategoryToExpenseCategory(nextCategory),
      amount: totalCost,
      incurredAt: nextImportedAt,
      description: buildSupplyExpenseDescription({
        itemName: nextItemName,
        quantity: nextQuantity,
        unit: nextUnit,
        unitPrice: nextUnitPrice
      })
    };

    if (shouldSync && totalCost > 0) {
      if (operatingExpenseId) {
        await tx.operatingExpense.update({ where: { id: operatingExpenseId }, data: expenseData });
      } else {
        const exp = await tx.operatingExpense.create({
          data: { ...expenseData, recordedById: actorId }
        });
        operatingExpenseId = exp.id;
      }
    } else if (!shouldSync && operatingExpenseId) {
      await tx.operatingExpense.deleteMany({ where: { id: operatingExpenseId } });
      operatingExpenseId = null;
    }

    const entry = await tx.supplyEntry.update({
      where: { id },
      data: {
        vehicleId: nextVehicleId,
        operatingExpenseId,
        category: nextCategory,
        fuelType: nextFuelType,
        itemName: nextItemName,
        unit: nextUnit,
        quantity: nextQuantity,
        unitPrice: nextUnitPrice,
        totalCost,
        ...(input.supplier !== undefined ? { supplier: input.supplier?.trim() || null } : {}),
        importedAt: nextImportedAt,
        ...(input.note !== undefined ? { note: input.note?.trim() || null } : {})
      },
      include: {
        vehicle: { select: { id: true, plateNumber: true, brand: true, model: true, ownershipType: true } },
        recordedBy: { select: { id: true, fullName: true, username: true } }
      }
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: "SUPPLY_ENTRY_UPDATED",
        entityType: "SUPPLY_ENTRY",
        entityId: entry.id,
        metadata: {
          itemName: entry.itemName,
          quantity: Number(entry.quantity),
          unitPrice: Number(entry.unitPrice),
          totalCost: Number(entry.totalCost)
        }
      }
    });
    return entry;
  });

  emitAdmin();
  return updated;
}

export async function deleteSupplyEntry(id: string, actorId: string) {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.supplyEntry.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "SUPPLY_ENTRY_NOT_FOUND", "Không tìm thấy phiếu nhập nguyên liệu");

    await tx.supplyEntry.delete({ where: { id } });
    if (existing.operatingExpenseId) {
      await tx.operatingExpense.deleteMany({ where: { id: existing.operatingExpenseId } });
    }
    await tx.auditLog.create({
      data: {
        actorId,
        action: "SUPPLY_ENTRY_DELETED",
        entityType: "SUPPLY_ENTRY",
        entityId: id
      }
    });
  });

  emitAdmin();
  return { deleted: true };
}
