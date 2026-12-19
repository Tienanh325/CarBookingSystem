import { dossierValidThrough } from "./vehicle-dossier";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { buildLocationKeywords } from "./vehicle-location";

export const RENTAL_LOCKING_STATUSES = [
  "PENDING_PAYMENT",
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "DRIVER_ASSIGNED",
  "READY_FOR_HANDOVER",
  "IN_RENTAL",
  "OVERDUE",
  "RETURN_INSPECTION",
  "DISPUTED"
] as const;

export function activeRentalLockWhere(now = new Date()): Prisma.RentalBookingWhereInput {
  return {
    OR: [
      {
        status: {
          in: [
            "PENDING_CONFIRMATION",
            "CONFIRMED",
            "DRIVER_ASSIGNED",
            "READY_FOR_HANDOVER",
            "IN_RENTAL",
            "OVERDUE",
            "RETURN_INSPECTION",
            "DISPUTED"
          ]
        }
      },
      {
        status: "PENDING_PAYMENT",
        OR: [{ paymentExpiresAt: null }, { paymentExpiresAt: { gt: now } }]
      }
    ]
  };
}

export async function listVehicleTypes() {
  return prisma.vehicleType.findMany({
    where: { isActive: true },
    orderBy: [{ category: "asc" }, { capacity: "asc" }]
  });
}

export async function listAvailableVehicles(query: {
  pickupAt?: Date;
  returnAt?: Date;
  rentalMode?: "SELF_DRIVE" | "WITH_DRIVER";
  vehicleTypeId?: string;
  category?: "MOTORBIKE" | "CAR";
  ownershipType?: "PLATFORM" | "PARTNER";
  transmission?: "AUTO" | "MANUAL";
  fuelType?: "GASOLINE" | "DIESEL" | "ELECTRIC" | "HYBRID";
  minSeats?: number;
  supportsDelivery?: boolean;
  search?: string;
  location?: string;
  page: number;
  limit: number;
}) {
  if (query.pickupAt && query.returnAt && query.returnAt <= query.pickupAt) {
    throw new ApiError(422, "RENTAL_TIME_INVALID", "Thoi gian tra xe phai sau thoi gian nhan xe");
  }

  const now = new Date();
  const andClauses: Prisma.VehicleWhereInput[] = [dossierValidThrough(query.returnAt ?? now)];

  if (query.location) {
    const locationKeywords = buildLocationKeywords(query.location);
    if (locationKeywords.length > 0) {
      andClauses.push({
        OR: locationKeywords.map((keyword) => ({
          pickupAddress: { contains: keyword }
        }))
      });
    }
  }

  const where: Prisma.VehicleWhereInput = {
    registrationStatus: "APPROVED",
    isActive: true,
    ...(query.vehicleTypeId ? { vehicleTypeId: query.vehicleTypeId } : {}),
    ...(query.category ? { vehicleType: { category: query.category } } : {}),
    ...(query.ownershipType ? { ownershipType: query.ownershipType } : {}),
    ...(query.transmission ? { transmission: query.transmission } : {}),
    ...(query.fuelType ? { fuelType: query.fuelType } : {}),
    ...(query.minSeats ? { seats: { gte: query.minSeats } } : {}),
    ...(query.supportsDelivery !== undefined ? { supportsDelivery: query.supportsDelivery } : {}),
    ...(query.search
      ? {
          OR: [
            { brand: { contains: query.search } },
            { model: { contains: query.search } },
            { pickupAddress: { contains: query.search } },
            { plateNumber: { contains: query.search } }
          ]
        }
      : {})
  };

  if (query.pickupAt && query.returnAt) {
    const start = query.pickupAt;
    const end = query.returnAt;
    andClauses.push(
      {
        availabilityBlocks: {
          none: {
            startAt: { lt: end },
            endAt: { gt: start }
          }
        }
      },
      {
        legs: {
          none: {
            startAt: { lt: new Date(end.getTime() + 60 * 60000) },
            endAt: { gt: new Date(start.getTime() - 60 * 60000) }
          }
        }
      },
      {
        rentals: {
          none: {
            ...activeRentalLockWhere(now),
            pickupAt: { lt: new Date(end.getTime() + 60 * 60_000) },
            returnAt: { gt: new Date(start.getTime() - 60 * 60_000) }
          }
        }
      }
    );
  }

  if (andClauses.length > 0) {
    where.AND = andClauses;
  }

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    prisma.vehicle.findMany({
      where,
      include: {
        vehicleType: true,
        _count: { select: { ratings: true } },
        images: { orderBy: { sortOrder: "asc" } },
        owner: { include: { user: { select: { id: true, fullName: true } } } }
      },
      orderBy: [{ ratingAvg: "desc" }, { dailyRate: "asc" }],
      skip,
      take: query.limit
    }),
    prisma.vehicle.count({ where })
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function getVehicleDetails(id: string) {
  const now = new Date();
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    include: {
      vehicleType: true,
      images: { orderBy: { sortOrder: "asc" } },
      owner: {
        select: {
          id: true,
          businessName: true,
          ratingAvg: true,
          ratingCount: true,
          totalRentals: true,
          user: { select: { id: true, fullName: true } }
        }
      },
      _count: { select: { ratings: true } },
      ratings: {
        select: { id: true, vehicleScore: true, comment: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 20
      },
      availabilityBlocks: {
        where: { endAt: { gt: now } },
        orderBy: { startAt: "asc" }
      },
      rentals: {
        where: {
          ...activeRentalLockWhere(now),
          returnAt: { gt: now }
        },
        select: { id: true, pickupAt: true, returnAt: true, status: true },
        orderBy: { pickupAt: "asc" }
      }
    }
  });

  if (!vehicle) {
    throw new ApiError(404, "VEHICLE_NOT_FOUND", "Khong tim thay phuong tien");
  }

  const busyIntervals = [
    ...vehicle.availabilityBlocks.map((b) => ({ startAt: b.startAt, endAt: b.endAt, source: b.reason })),
    ...vehicle.rentals.map((r) => ({ startAt: r.pickupAt, endAt: r.returnAt, source: "BOOKING" }))
  ];

  return {
    ...vehicle,
    busyIntervals
  };
}
