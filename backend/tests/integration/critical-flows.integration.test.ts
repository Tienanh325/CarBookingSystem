import "dotenv/config";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { prisma } from "../../src/config/prisma";
import { createNotification } from "../../src/modules/notifications/notification.service";
import { signVietQrWebhook } from "../../src/modules/payments/payment.service";
import {
  createRental,
  customerConfirmCheckIn,
  requestExtension,
  submitCheckIn
} from "../../src/modules/rentals/rental.service";
import { rentalStartPin } from "../../src/modules/rentals/rental-pin";
import { estimateRentalQuote } from "../../src/modules/pricing/pricing.service";
import { createBlock, reviewExtension } from "../../src/modules/owners/owner.service";
import type { RoleName } from "../../src/utils/roles";

const databaseConfigured = Boolean(process.env.DATABASE_URL?.trim());
const integrationDescribe = databaseConfigured ? describe.sequential : describe.skip;
const app = createApp();
const runId = `it-${randomUUID()}`;
const password = "Integration@123";

type Actor = {
  id: string;
  phone: string;
  role: RoleName;
  token: string;
};

const actors = {} as Record<RoleName, Actor>;
let secondCustomer: Actor;
let vehicleTypeId = "";
let ownerProfileId = "";
let driverProfileId = "";
let partnerVehicleId = "";
let platformVehicleId = "";
let refundRentalId = "";
let otherCustomerRentalId = "";
let driverOwnedRentalId = "";

const tracked = {
  userIds: [] as string[],
  vehicleIds: [] as string[],
  rentalIds: [] as string[],
  expenseIds: [] as string[],
  topUpIds: [] as string[],
  webhookEventIds: [] as string[],
  providerTransactionIds: [] as string[],
  promotionIds: [] as string[]
};

function auth(actor: Actor) {
  return { Authorization: `Bearer ${actor.token}` };
}

function phoneFor(index: number) {
  const timestamp = Date.now().toString().slice(-8);
  return `08${timestamp}${String(index).padStart(2, "0")}`;
}

async function createUser(role: RoleName, index: number, passwordHash: string, customer = false) {
  const roleRow = await prisma.role.upsert({
    where: { name: role },
    create: { name: role, label: `Integration ${role}` },
    update: {}
  });
  const user = await prisma.user.create({
    data: {
      phone: phoneFor(index),
      fullName: `${runId} ${role} ${index}`,
      passwordHash,
      roles: { create: { roleId: roleRow.id } },
      ...(customer ? { customerProfile: { create: {} } } : {})
    }
  });
  tracked.userIds.push(user.id);
  return { id: user.id, phone: user.phone, role, token: "" } satisfies Actor;
}

async function login(actor: Actor) {
  const response = await request(app).post("/api/auth/login").send({
    phone: actor.phone,
    password
  });
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  actor.token = response.body.data.tokens.accessToken as string;
}

async function createRentalFixture(input: {
  customerId: string;
  vehicleId: string;
  ownerId?: string;
  driverId?: string;
  rentalMode?: "SELF_DRIVE" | "WITH_DRIVER";
  paymentMethod?: "CASH" | "WALLET" | "VIETQR";
  status: "COMPLETED" | "CONFIRMED";
  finalTotal?: number;
}) {
  const now = Date.now();
  const pickupAt = new Date(now + 12 * 86_400_000);
  const returnAt = new Date(now + 13 * 86_400_000);
  const total = input.finalTotal ?? 1_000_000;
  const booking = await prisma.rentalBooking.create({
    data: {
      bookingCode: `IT-${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`,
      customerId: input.customerId,
      vehicleId: input.vehicleId,
      ownerId: input.ownerId,
      driverId: input.driverId,
      rentalMode: input.rentalMode ?? "SELF_DRIVE",
      pickupMethod: "SELF_PICKUP",
      pickupAddress: `${runId} pickup`,
      pickupLat: 10.7769,
      pickupLng: 106.7009,
      returnAddress: `${runId} return`,
      returnLat: 10.7769,
      returnLng: 106.7009,
      pickupAt,
      returnAt,
      baseRentalFee: total,
      pricingSnapshot: {
        hourlyRate: 120000,
        dailyRate: 800000,
        driverHourlyRate: 50000,
        driverDailyRate: 350000,
        extensionSurchargeRules: [],
        weatherCondition: "NORMAL"
      },
      taxSnapshot: { vatRate: 0.1, taxInclusive: true },
      estimatedRentalTotal: total,
      finalTotal: input.status === "COMPLETED" ? total : null,
      platformGrossRevenue: input.status === "COMPLETED" ? Math.round(total * 0.15) : 0,
      platformNetRevenue: input.status === "COMPLETED" ? Math.round((total * 0.15) / 1.1) : 0,
      paymentMethod: input.paymentMethod ?? "VIETQR",
      status: input.status,
      completedAt: input.status === "COMPLETED" ? new Date() : null
    }
  });
  tracked.rentalIds.push(booking.id);
  return booking;
}

async function cleanupFixtures() {
  if (!tracked.userIds.length && !vehicleTypeId) return;

  const [customerWallets, ownerWallets, driverWallets] = await Promise.all([
    prisma.customerWallet.findMany({ where: { userId: { in: tracked.userIds } }, select: { id: true } }),
    ownerProfileId
      ? prisma.ownerWallet.findMany({ where: { ownerId: ownerProfileId }, select: { id: true } })
      : Promise.resolve([]),
    driverProfileId
      ? prisma.driverWallet.findMany({ where: { driverId: driverProfileId }, select: { id: true } })
      : Promise.resolve([])
  ]);

  const customerWalletIds = customerWallets.map((w) => w.id);
  const ownerWalletIds = ownerWallets.map((w) => w.id);
  const driverWalletIds = driverWallets.map((w) => w.id);
  const auditEntityIds = [
    ...tracked.rentalIds,
    ...tracked.vehicleIds,
    ...tracked.expenseIds,
    ...tracked.topUpIds,
    ...tracked.webhookEventIds,
    ...customerWalletIds,
    ...ownerWalletIds,
    ...driverWalletIds
  ];

  await prisma.$transaction(async (tx) => {
    await tx.auditLog.deleteMany({
      where: {
        OR: [
          { actorId: { in: tracked.userIds } },
          ...(auditEntityIds.length ? [{ entityId: { in: auditEntityIds } }] : [])
        ]
      }
    });
    await tx.paymentWebhookEvent.deleteMany({
      where: {
        OR: [
          { providerTransactionId: { in: tracked.providerTransactionIds } },
          ...(tracked.webhookEventIds.length ? [{ id: { in: tracked.webhookEventIds } }] : [])
        ]
      }
    });
    await tx.taxWithholding.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.operatingExpense.deleteMany({
      where: {
        OR: [
          { id: { in: tracked.expenseIds } },
          { rentalId: { in: tracked.rentalIds } },
          { vehicleId: { in: tracked.vehicleIds } }
        ]
      }
    });
    await tx.refundRequest.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    const tickets = await tx.supportTicket.findMany({
      where: {
        OR: [
          { customerId: { in: tracked.userIds } },
          { ownerId: ownerProfileId || "missing" },
          { driverId: driverProfileId || "missing" }
        ]
      },
      select: { id: true }
    });
    await tx.ticketMessage.deleteMany({ where: { ticketId: { in: tickets.map((t) => t.id) } } });
    await tx.supportTicket.deleteMany({ where: { id: { in: tickets.map((t) => t.id) } } });
    await tx.sosAlert.deleteMany({ where: { userId: { in: tracked.userIds } } });
    await tx.emergencyContact.deleteMany({ where: { userId: { in: tracked.userIds } } });
    await tx.rentalMessage.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.rentalShareLink.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.withdrawalRequest.deleteMany({
      where: {
        OR: [{ driverId: driverProfileId || "missing" }, { ownerId: ownerProfileId || "missing" }]
      }
    });
    await tx.customerWalletTransaction.deleteMany({
      where: {
        OR: [
          { walletId: { in: customerWalletIds } },
          { rentalId: { in: tracked.rentalIds } },
          { topUpId: { in: tracked.topUpIds } }
        ]
      }
    });
    await tx.ownerWalletTransaction.deleteMany({
      where: { OR: [{ walletId: { in: ownerWalletIds } }, { rentalId: { in: tracked.rentalIds } }] }
    });
    await tx.walletTransaction.deleteMany({
      where: { OR: [{ walletId: { in: driverWalletIds } }, { rentalId: { in: tracked.rentalIds } }] }
    });
    await tx.walletTopUp.deleteMany({ where: { id: { in: tracked.topUpIds } } });
    await tx.payment.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.invoice.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.rating.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.promotionUsage.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.rentalExtension.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.rentalExtraCharge.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    const inspections = await tx.rentalInspection.findMany({
      where: { rentalId: { in: tracked.rentalIds } },
      select: { id: true }
    });
    await tx.rentalInspectionPhoto.deleteMany({
      where: { inspectionId: { in: inspections.map((i) => i.id) } }
    });
    await tx.rentalInspection.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.rentalLocationPoint.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.rentalStatusLog.deleteMany({ where: { rentalId: { in: tracked.rentalIds } } });
    await tx.rentalBooking.deleteMany({ where: { id: { in: tracked.rentalIds } } });
    await tx.promotion.deleteMany({ where: { id: { in: tracked.promotionIds } } });
    await tx.vehicleAvailabilityBlock.deleteMany({ where: { vehicleId: { in: tracked.vehicleIds } } });
    await tx.vehicleDocument.deleteMany({ where: { vehicleId: { in: tracked.vehicleIds } } });
    await tx.vehicleImage.deleteMany({ where: { vehicleId: { in: tracked.vehicleIds } } });
    await tx.vehicle.deleteMany({ where: { id: { in: tracked.vehicleIds } } });
    await tx.customerWallet.deleteMany({ where: { id: { in: customerWalletIds } } });
    await tx.ownerWallet.deleteMany({ where: { id: { in: ownerWalletIds } } });
    await tx.driverWallet.deleteMany({ where: { id: { in: driverWalletIds } } });
    if (ownerProfileId) await tx.ownerProfile.deleteMany({ where: { id: ownerProfileId } });
    if (driverProfileId) await tx.driverProfile.deleteMany({ where: { id: driverProfileId } });
    await tx.customerDocument.deleteMany({ where: { userId: { in: tracked.userIds } } });
    await tx.authSession.deleteMany({ where: { userId: { in: tracked.userIds } } });
    await tx.user.deleteMany({ where: { id: { in: tracked.userIds } } });
    if (vehicleTypeId) {
      await tx.surchargeRule.deleteMany({ where: { vehicleTypeId } });
      await tx.vehicleType.deleteMany({ where: { id: vehicleTypeId } });
    }
  });
}

integrationDescribe("GoRent critical API, unified 3-in-1 rental, and financial flows", () => {
  beforeAll(async () => {
    try {
      await prisma.$connect();
      await prisma.$queryRaw`SELECT 1`;
      await prisma.role.count();
    } catch (cause) {
      throw new Error(
        "Integration DATABASE_URL is configured, but MySQL is unreachable or migrations are missing.",
        { cause }
      );
    }

    const passwordHash = await bcrypt.hash(password, 4);
    const vehicleType = await prisma.vehicleType.create({
      data: {
        code: `IT${randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase()}`,
        name: `${runId} Sedan 4 Cho`,
        category: "CAR",
        capacity: 4,
        requiredLicenseClass: "B1",
        defaultHourlyRate: 120_000,
        defaultDailyRate: 800_000,
        defaultDeposit: 5_000_000
      }
    });
    vehicleTypeId = vehicleType.id;

    actors.CUSTOMER = await createUser("CUSTOMER", 1, passwordHash, true);
    secondCustomer = await createUser("CUSTOMER", 2, passwordHash, true);
    actors.ADMIN = await createUser("ADMIN", 3, passwordHash);

    await prisma.customerDocument.createMany({
      data: [
        {
          userId: actors.CUSTOMER.id,
          type: "IDENTITY",
          documentNumber: `CCCD-${runId.slice(0, 12)}`,
          fileUrl: "https://storage.local/it-cccd.png",
          status: "APPROVED",
          expiresAt: new Date(Date.now() + 365 * 86_400_000),
          verifiedAt: new Date()
        },
        {
          userId: actors.CUSTOMER.id,
          type: "DRIVER_LICENSE",
          documentNumber: `GPLX-${runId.slice(0, 12)}`,
          licenseClass: "B2",
          fileUrl: "https://storage.local/it-gplx.png",
          status: "APPROVED",
          expiresAt: new Date(Date.now() + 365 * 86_400_000),
          verifiedAt: new Date()
        }
      ]
    });

    await prisma.customerWallet.create({
      data: {
        userId: actors.CUSTOMER.id,
        availableBalance: 20_000_000,
        transactions: {
          create: {
            amount: 20_000_000,
            availableDelta: 20_000_000,
            type: "TOP_UP",
            description: `${runId} opening customer wallet`
          }
        }
      }
    });

    const ownerRole = await prisma.role.upsert({
      where: { name: "OWNER" },
      create: { name: "OWNER", label: "Integration OWNER" },
      update: {}
    });
    const ownerUser = await prisma.user.create({
      data: {
        phone: phoneFor(7),
        fullName: `${runId} OWNER`,
        passwordHash,
        roles: { create: { roleId: ownerRole.id } },
        ownerProfile: {
          create: {
            businessName: `${runId} Partner Garage`,
            identityNumber: `${runId.slice(0, 20)}-owner`,
            taxProfileType: "INDIVIDUAL",
            verificationStatus: "APPROVED",
            approvedAt: new Date(),
            wallet: {
              create: {
                availableBalance: 500_000,
                transactions: {
                  create: {
                    amount: 500_000,
                    availableDelta: 500_000,
                    type: "ADJUSTMENT",
                    description: `${runId} opening owner balance`
                  }
                }
              }
            }
          }
        }
      },
      include: { ownerProfile: true }
    });
    tracked.userIds.push(ownerUser.id);
    ownerProfileId = ownerUser.ownerProfile!.id;
    actors.OWNER = { id: ownerUser.id, phone: ownerUser.phone, role: "OWNER", token: "" };

    const driverRole = await prisma.role.upsert({
      where: { name: "DRIVER" },
      create: { name: "DRIVER", label: "Integration DRIVER" },
      update: {}
    });
    const driverUser = await prisma.user.create({
      data: {
        phone: phoneFor(8),
        fullName: `${runId} DRIVER`,
        passwordHash,
        roles: { create: { roleId: driverRole.id } },
        driverProfile: {
          create: {
            licenseNumber: `${runId.slice(0, 20)}-gplx`,
            licenseClass: "B2",
            identityNumber: `${runId.slice(0, 20)}-drv`,
            employmentType: "FREELANCE_PARTNER",
            verificationStatus: "APPROVED",
            onlineStatus: "ONLINE",
            approvedAt: new Date(),
            location: { create: { lat: 10.7769, lng: 106.7009 } },
            wallet: {
              create: {
                availableBalance: 300_000,
                transactions: {
                  create: {
                    amount: 300_000,
                    availableDelta: 300_000,
                    type: "ADJUSTMENT",
                    description: `${runId} opening driver balance`
                  }
                }
              }
            }
          }
        }
      },
      include: { driverProfile: true }
    });
    tracked.userIds.push(driverUser.id);
    driverProfileId = driverUser.driverProfile!.id;
    actors.DRIVER = { id: driverUser.id, phone: driverUser.phone, role: "DRIVER", token: "" };

    const partnerVeh = await prisma.vehicle.create({
      data: {
        ownershipType: "PARTNER",
        ownerId: ownerProfileId,
        vehicleTypeId,
        plateNumber: `ITP${randomUUID().replaceAll("-", "").slice(0, 7).toUpperCase()}`,
        brand: "Toyota",
        model: "Vios",
        year: 2024,
        transmission: "AUTO",
        fuelType: "GASOLINE",
        seats: 5,
        supportedModes: "BOTH",
        supportsDelivery: true,
        hourlyRate: 120_000,
        dailyRate: 800_000,
        driverHourlyRate: 50_000,
        driverDailyRate: 350_000,
        bookingDepositRate: 0.3,
        securityDepositAmount: 5_000_000,
        pickupAddress: "123 Le Loi, Quan 1, TP.HCM",
        pickupLat: 10.775,
        pickupLng: 106.701,
        registrationStatus: "APPROVED",
        isActive: true
      }
    });
    partnerVehicleId = partnerVeh.id;
    tracked.vehicleIds.push(partnerVehicleId);

    const platformVeh = await prisma.vehicle.create({
      data: {
        ownershipType: "PLATFORM",
        vehicleTypeId,
        plateNumber: `ITC${randomUUID().replaceAll("-", "").slice(0, 7).toUpperCase()}`,
        brand: "VinFast",
        model: "VF6",
        year: 2025,
        transmission: "AUTO",
        fuelType: "ELECTRIC",
        seats: 5,
        supportedModes: "BOTH",
        supportsDelivery: true,
        hourlyRate: 110_000,
        dailyRate: 700_000,
        driverHourlyRate: 50_000,
        driverDailyRate: 300_000,
        bookingDepositRate: 0.3,
        securityDepositAmount: 3_000_000,
        pickupAddress: "Depot GoRent Quan 3, TP.HCM",
        pickupLat: 10.782,
        pickupLng: 106.69,
        registrationStatus: "APPROVED",
        isActive: true
      }
    });
    platformVehicleId = platformVeh.id;
    tracked.vehicleIds.push(platformVehicleId);

    const refundRental = await createRentalFixture({
      customerId: actors.CUSTOMER.id,
      vehicleId: partnerVehicleId,
      ownerId: ownerProfileId,
      status: "COMPLETED",
      paymentMethod: "VIETQR",
      finalTotal: 1_000_000
    });
    refundRentalId = refundRental.id;
    await prisma.payment.create({
      data: {
        rentalId: refundRentalId,
        customerId: actors.CUSTOMER.id,
        amount: 1_000_000,
        rentalComponentAmount: 1_000_000,
        capturedAmount: 1_000_000,
        method: "VIETQR",
        provider: "INTEGRATION_FIXTURE",
        providerTransactionId: `${runId}-refund-payment`,
        status: "PAID",
        paidAt: new Date()
      }
    });

    const otherRental = await createRentalFixture({
      customerId: secondCustomer.id,
      vehicleId: platformVehicleId,
      status: "COMPLETED",
      paymentMethod: "VIETQR",
      finalTotal: 700_000
    });
    otherCustomerRentalId = otherRental.id;
    await prisma.payment.create({
      data: {
        rentalId: otherCustomerRentalId,
        customerId: secondCustomer.id,
        amount: 700_000,
        rentalComponentAmount: 700_000,
        capturedAmount: 700_000,
        method: "VIETQR",
        provider: "INTEGRATION_FIXTURE",
        providerTransactionId: `${runId}-other-payment`,
        status: "PAID",
        paidAt: new Date()
      }
    });

    const driverRental = await createRentalFixture({
      customerId: secondCustomer.id,
      vehicleId: platformVehicleId,
      driverId: driverProfileId,
      rentalMode: "WITH_DRIVER",
      status: "COMPLETED",
      finalTotal: 900_000
    });
    driverOwnedRentalId = driverRental.id;

    await Promise.all([
      login(actors.CUSTOMER),
      login(secondCustomer),
      login(actors.ADMIN),
      login(actors.OWNER),
      login(actors.DRIVER)
    ]);
  });

  afterAll(async () => {
    if (databaseConfigured) {
      try {
        await cleanupFixtures();
      } finally {
        await prisma.$disconnect();
      }
    }
  });

  describe("rental extension transactions", () => {
    let sequence = 0;
    async function fixture(platform = false, withDriver = false) {
      const booking = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: platform ? platformVehicleId : partnerVehicleId,
        ownerId: platform ? undefined : ownerProfileId,
        driverId: withDriver ? driverProfileId : undefined,
        rentalMode: withDriver ? "WITH_DRIVER" : "SELF_DRIVE",
        paymentMethod: "WALLET",
        status: "CONFIRMED"
      });
      const pickupAt = new Date(Date.now() + (30 + sequence++ * 4) * 86_400_000);
      const returnAt = new Date(pickupAt.getTime() + 86_400_000);
      const rental = await prisma.rentalBooking.update({
        where: { id: booking.id },
        data: { pickupAt, returnAt, status: "IN_RENTAL" }
      });
      return { rental, newReturnAt: new Date(returnAt.getTime() + 6 * 3_600_000) };
    }

    async function conflictingBooking(rental: Awaited<ReturnType<typeof fixture>>["rental"], driver = false) {
      const conflict = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: driver ? platformVehicleId : partnerVehicleId,
        ownerId: driver ? undefined : ownerProfileId,
        driverId: driver ? driverProfileId : undefined,
        rentalMode: driver ? "WITH_DRIVER" : "SELF_DRIVE",
        status: "CONFIRMED"
      });
      return prisma.rentalBooking.update({
        where: { id: conflict.id },
        data: {
          pickupAt: new Date(rental.returnAt.getTime() + 2 * 3_600_000),
          returnAt: new Date(rental.returnAt.getTime() + 12 * 3_600_000)
        }
      });
    }

    async function expectUnchanged(
      rental: Awaited<ReturnType<typeof fixture>>["rental"],
      extensionId: string
    ) {
      const current = await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } });
      expect(current.returnAt).toEqual(rental.returnAt);
      expect(current.estimatedRentalTotal.toString()).toBe(rental.estimatedRentalTotal.toString());
      expect(await prisma.payment.count({ where: { rentalId: rental.id, purpose: "EXTENSION" } })).toBe(0);
      expect(await prisma.customerWalletTransaction.count({ where: { rentalId: rental.id } })).toBe(0);
      expect((await prisma.rentalExtension.findUniqueOrThrow({ where: { id: extensionId } })).status).toBe(
        "PENDING"
      );
    }

    it("paginates over 100 rentals with stable ordering and actor isolation", async () => {
      const first = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: partnerVehicleId,
        ownerId: ownerProfileId,
        driverId: driverProfileId,
        status: "COMPLETED"
      });
      const template = await prisma.rentalBooking.findUniqueOrThrow({ where: { id: first.id } });
      const rows = Array.from({ length: 104 }, () => ({
        ...template,
        customerVehicleInfo: undefined,
        driverPreferences: undefined,
        surchargeBreakdown: undefined,
        pricingSnapshot: undefined,
        taxSnapshot: undefined,
        fareBreakdown: undefined,
        id: randomUUID(),
        bookingCode: "IT-" + randomUUID().slice(0, 28),
        createdAt: new Date("2020-01-01")
      }));
      tracked.rentalIds.push(...rows.map((row) => row.id));
      await prisma.rentalBooking.createMany({ data: rows });
      for (const role of ["CUSTOMER", "OWNER", "DRIVER"] as const) {
        const path = `/api/rentals/history?as=${role.toLowerCase()}&limit=100`;
        const result = await request(app).get(path).set(auth(actors[role]));
        expect(result.status, JSON.stringify(result.body)).toBe(200);
        expect(result.body.data.total).toBeGreaterThanOrEqual(105);
        expect(result.body.data.items).toHaveLength(100);
        const next = await request(app)
          .get(path + "&page=2")
          .set(auth(actors[role]));
        const ids = new Set(result.body.data.items.map((row: { id: string }) => row.id));
        expect(next.body.data.items.length).toBeGreaterThan(0);
        expect(next.body.data.items.every((row: { id: string }) => !ids.has(row.id))).toBe(true);
        const again = await request(app)
          .get(path + "&page=2")
          .set(auth(actors[role]));
        expect(again.body.data.items.map((row: { id: string }) => row.id)).toEqual(
          next.body.data.items.map((row: { id: string }) => row.id)
        );
        const last = await request(app)
          .get(path + "&page=999")
          .set(auth(actors[role]));
        expect(last.body.data.page).toBe(Math.ceil(result.body.data.total / 100));
      }
      const other = await request(app).get("/api/rentals/history?as=customer").set(auth(secondCustomer));
      expect(
        other.body.data.items.every((row: { customerId: string }) => row.customerId === secondCustomer.id)
      ).toBe(true);
      expect((await request(app).get("/api/rentals/history?as=owner").set(auth(secondCustomer))).status).toBe(
        403
      );
      expect((await request(app).get("/api/rentals/history?page=0").set(auth(actors.CUSTOMER))).status).toBe(
        422
      );
    });

    it("paginates all wallet ledgers without exposing another account", async () => {
      const customer = await prisma.customerWallet.findUniqueOrThrow({
        where: { userId: actors.CUSTOMER.id }
      });
      const owner = await prisma.ownerWallet.findUniqueOrThrow({ where: { ownerId: ownerProfileId } });
      const driver = await prisma.driverWallet.findUniqueOrThrow({ where: { driverId: driverProfileId } });
      const rows = (walletId: string) =>
        Array.from({ length: 105 }, () => ({
          walletId,
          type: "ADJUSTMENT" as const,
          amount: 0,
          description: runId,
          createdAt: new Date("2020-01-01")
        }));
      await prisma.customerWalletTransaction.createMany({ data: rows(customer.id) });
      await prisma.ownerWalletTransaction.createMany({ data: rows(owner.id) });
      await prisma.walletTransaction.createMany({ data: rows(driver.id) });
      for (const [role, walletId] of [
        ["CUSTOMER", customer.id],
        ["OWNER", owner.id],
        ["DRIVER", driver.id]
      ] as const) {
        const path = `/api/${role.toLowerCase()}s/me/wallet/transactions`;
        const first = await request(app)
          .get(path + "?limit=100")
          .set(auth(actors[role]));
        expect(first.status, JSON.stringify(first.body)).toBe(200);
        expect(first.body.data.items).toHaveLength(100);
        const second = await request(app)
          .get(path + "?limit=100&page=2")
          .set(auth(actors[role]));
        const ids = new Set(first.body.data.items.map((row: { id: string }) => row.id));
        expect(second.body.data.items.length).toBeGreaterThan(0);
        expect(
          second.body.data.items.every(
            (row: { id: string; walletId: string }) => !ids.has(row.id) && row.walletId === walletId
          )
        ).toBe(true);
        expect(
          (
            await request(app)
              .get(path + "?limit=101")
              .set(auth(actors[role]))
          ).status
        ).toBe(422);
        expect((await request(app).get(path)).status).toBe(401);
      }
      const other = await request(app)
        .get("/api/customers/me/wallet/transactions?walletId=" + customer.id)
        .set(auth(secondCustomer));
      expect(other.status).toBe(200);
      expect(other.body.data.items.every((row: { walletId: string }) => row.walletId !== customer.id)).toBe(
        true
      );
    });

    it("keeps booking prices and frozen surcharges after live rates change, and stores extension calculation", async () => {
      const { rental, newReturnAt } = await fixture(false, true);
      const vehicle = await prisma.vehicle.findUniqueOrThrow({ where: { id: partnerVehicleId } });
      const rule = await prisma.surchargeRule.create({
        data: {
          name: `${runId} frozen`,
          vehicleTypeId,
          type: "CUSTOM",
          multiplier: 1,
          fixedAmount: 1000,
          activeFrom: new Date(rental.pickupAt.getTime() - 86400000),
          activeTo: new Date(newReturnAt.getTime() + 86400000)
        }
      });
      const quote = await estimateRentalQuote({
        vehicleId: partnerVehicleId,
        rentalMode: "WITH_DRIVER",
        pickupMethod: "SELF_PICKUP",
        pickupAt: rental.pickupAt,
        returnAt: rental.returnAt
      });
      await prisma.rentalBooking.update({
        where: { id: rental.id },
        data: { pricingSnapshot: quote.pricingSnapshot, taxSnapshot: quote.taxSnapshot }
      });
      try {
        await prisma.vehicle.update({
          where: { id: partnerVehicleId },
          data: { hourlyRate: 999999, dailyRate: 9999999, driverHourlyRate: 999999, driverDailyRate: 9999999 }
        });
        await prisma.surchargeRule.update({
          where: { id: rule.id },
          data: { fixedAmount: 999999, isActive: false }
        });
        const quoted = await request(app)
          .get(`/api/rentals/${rental.id}/extension-quote`)
          .query({ newReturnAt: newReturnAt.toISOString() })
          .set(auth(actors.CUSTOMER));
        expect(quoted.status, JSON.stringify(quoted.body)).toBe(200);
        expect(
          (
            await request(app)
              .get(`/api/rentals/${rental.id}/extension-quote`)
              .query({ newReturnAt: newReturnAt.toISOString() })
              .set(auth(secondCustomer))
          ).status
        ).toBe(404);
        expect(await prisma.rentalExtension.count({ where: { rentalId: rental.id } })).toBe(0);
        const submitted = await request(app)
          .post(`/api/rentals/${rental.id}/extensions`)
          .set(auth(actors.CUSTOMER))
          .send({ newReturnAt: newReturnAt.toISOString() });
        expect(submitted.status, JSON.stringify(submitted.body)).toBe(201);
        const extension = await prisma.rentalExtension.findUniqueOrThrow({
          where: { id: submitted.body.data.id }
        });
        expect(Number(extension.totalAmount)).toBe(quoted.body.data.totalAmount);
        expect(Number(extension.additionalBaseFee)).toBe(Number(vehicle.hourlyRate) * 6);
        expect(Number(extension.driverFee)).toBe(Number(vehicle.driverHourlyRate) * 6);
        expect(extension.pricingSnapshot).toMatchObject({
          policy: "BOOKING_RATES_ADDITIONAL_PERIOD_V1",
          hourlyRate: Number(vehicle.hourlyRate),
          vatRate: quote.taxSnapshot.vatRate,
          surchargeBreakdown: expect.arrayContaining([
            expect.objectContaining({ ruleId: rule.id, amount: 1000 })
          ])
        });
        await reviewExtension(actors.OWNER.id, extension.id, { approve: true });
        const updated = await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } });
        expect(Number(updated.estimatedRentalTotal)).toBe(
          Number(rental.estimatedRentalTotal) + Number(extension.totalAmount)
        );
        expect(Number(updated.subtotalBeforeTax)).toBe(
          Number(rental.subtotalBeforeTax) + Number(extension.totalAmount) - Number(extension.vatAmount)
        );
      } finally {
        await prisma.vehicle.update({
          where: { id: vehicle.id },
          data: {
            hourlyRate: vehicle.hourlyRate,
            dailyRate: vehicle.dailyRate,
            driverHourlyRate: vehicle.driverHourlyRate,
            driverDailyRate: vehicle.driverDailyRate
          }
        });
        await prisma.surchargeRule.delete({ where: { id: rule.id } });
      }
    });

    it("uses the stored depot for delivery fees and rejects unresolved destinations", async () => {
      const { rental } = await fixture();
      const input = {
        vehicleId: partnerVehicleId,
        rentalMode: "SELF_DRIVE" as const,
        pickupMethod: "DELIVERY" as const,
        pickupAt: rental.pickupAt,
        returnAt: rental.returnAt,
        deliveryPoint: { address: "Destination", lat: 10.734, lng: 106.7218 }
      };
      const quote = await estimateRentalQuote(input);
      const forged = await estimateRentalQuote({ ...input, deliveryOriginPoint: input.deliveryPoint });
      expect(forged.deliveryDistanceKm).toBe(quote.deliveryDistanceKm);
      expect(forged.deliveryFee).toBe(quote.deliveryFee);
      expect(quote.deliveryDistanceKm).toBeGreaterThan(0);
      expect(quote.pricingSnapshot).toMatchObject({ deliveryDistanceMethod: "HAVERSINE_ESTIMATE_1_2" });
      await expect(
        estimateRentalQuote({ ...input, deliveryPoint: { address: "Unknown location" } })
      ).rejects.toMatchObject({ code: "DELIVERY_LOCATION_UNRESOLVED" });
    });

    it("reuses concurrent pending requests and charges exactly once for concurrent owner approvals", async () => {
      const { rental, newReturnAt } = await fixture();
      const requests = await Promise.all([
        requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt }),
        requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt })
      ]);
      expect(requests[0].id).toBe(requests[1].id);
      expect(await prisma.rentalExtension.count({ where: { rentalId: rental.id } })).toBe(1);
      const extension = requests[0];
      const before = await prisma.customerWallet.findUniqueOrThrow({ where: { userId: actors.CUSTOMER.id } });
      const results = await Promise.allSettled([
        reviewExtension(actors.OWNER.id, extension.id, { approve: true }),
        reviewExtension(actors.OWNER.id, extension.id, { approve: true })
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
      expect(rejected.reason).toMatchObject({ code: "EXTENSION_ALREADY_REVIEWED" });
      const updated = await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } });
      expect(updated.returnAt).toEqual(newReturnAt);
      expect(Number(updated.estimatedRentalTotal)).toBe(
        Number(rental.estimatedRentalTotal) + Number(extension.totalAmount)
      );
      expect(await prisma.payment.count({ where: { rentalId: rental.id, purpose: "EXTENSION" } })).toBe(1);
      expect(
        await prisma.customerWalletTransaction.count({ where: { rentalId: rental.id, type: "HOLD" } })
      ).toBe(1);
      const after = await prisma.customerWallet.findUniqueOrThrow({ where: { userId: actors.CUSTOMER.id } });
      expect(Number(before.availableBalance) - Number(after.availableBalance)).toBe(
        Number(extension.totalAmount)
      );
      expect(Number(after.heldBalance) - Number(before.heldBalance)).toBe(Number(extension.totalAmount));
      await expect(reviewExtension(actors.OWNER.id, extension.id, { approve: true })).rejects.toMatchObject({
        code: "EXTENSION_ALREADY_REVIEWED"
      });
    });

    it("serializes automatic approvals so duplicate requests cannot hold or charge twice", async () => {
      const { rental, newReturnAt } = await fixture(true);
      const results = await Promise.allSettled([
        requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt }),
        requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt })
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({
        code: "EXTENSION_TIME_INVALID"
      });
      const extension = await prisma.rentalExtension.findFirstOrThrow({ where: { rentalId: rental.id } });
      const updated = await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } });
      expect(Number(updated.estimatedRentalTotal)).toBe(
        Number(rental.estimatedRentalTotal) + Number(extension.totalAmount)
      );
      expect(await prisma.rentalExtension.count({ where: { rentalId: rental.id } })).toBe(1);
      expect(await prisma.payment.count({ where: { rentalId: rental.id, purpose: "EXTENSION" } })).toBe(1);
      expect(
        await prisma.customerWalletTransaction.count({ where: { rentalId: rental.id, type: "HOLD" } })
      ).toBe(1);
    });

    it.each([false, true])(
      "rechecks a competing booking created after the request (driver conflict: %s)",
      async (driver) => {
        const { rental, newReturnAt } = await fixture(false, driver);
        const extension = await requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt });
        await conflictingBooking(rental, driver);
        await expect(reviewExtension(actors.OWNER.id, extension.id, { approve: true })).rejects.toMatchObject(
          {
            code: driver ? "DRIVER_SCHEDULE_CONFLICT" : "VEHICLE_SCHEDULE_CONFLICT"
          }
        );
        await expectUnchanged(rental, extension.id);
      }
    );

    it("serializes a new booking against extension approval on the same vehicle", async () => {
      const { rental, newReturnAt } = await fixture();
      const extension = await requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt });
      const results = await Promise.allSettled([
        reviewExtension(actors.OWNER.id, extension.id, { approve: true }),
        createRental(actors.CUSTOMER.id, {
          vehicleId: partnerVehicleId,
          pickupAt: new Date(rental.returnAt.getTime() + 2 * 3_600_000),
          returnAt: new Date(rental.returnAt.getTime() + 12 * 3_600_000),
          rentalMode: "SELF_DRIVE",
          pickupMethod: "SELF_PICKUP",
          paymentMethod: "CASH"
        }).then((created) => {
          tracked.rentalIds.push(created.id);
          return created;
        })
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({
        code: "VEHICLE_SCHEDULE_CONFLICT"
      });
      if (results[0].status === "rejected") await expectUnchanged(rental, extension.id);
    });

    it("serializes maintenance creation against extension approval including turnaround time", async () => {
      const { rental, newReturnAt } = await fixture();
      const extension = await requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt });
      const results = await Promise.allSettled([
        reviewExtension(actors.OWNER.id, extension.id, { approve: true }),
        createBlock(actors.OWNER.id, partnerVehicleId, {
          startAt: new Date(newReturnAt.getTime() + 15 * 60_000),
          endAt: new Date(newReturnAt.getTime() + 3_600_000),
          reason: "MAINTENANCE"
        })
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const rejected = (results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason;
      expect(["VEHICLE_BLOCKED", "BLOCK_CONFLICTS_WITH_BOOKING"]).toContain(rejected.code);
      if (results[0].status === "rejected") await expectUnchanged(rental, extension.id);
    });

    it("rejects another pending request and refuses stale legacy extensions without charging twice", async () => {
      const { rental, newReturnAt } = await fixture();
      const extension = await requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt });
      await expect(
        requestExtension(rental.id, actors.CUSTOMER.id, {
          newReturnAt: new Date(newReturnAt.getTime() + 3_600_000)
        })
      ).rejects.toMatchObject({ code: "EXTENSION_PENDING" });
      const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...legacyData } = extension;
      const legacy = await prisma.rentalExtension.create({
        data: {
          ...legacyData,
          pricingSnapshot: extension.pricingSnapshot ?? undefined,
          newReturnAt: new Date(newReturnAt.getTime() + 3_600_000)
        }
      });
      await reviewExtension(actors.OWNER.id, extension.id, { approve: true });
      await expect(reviewExtension(actors.OWNER.id, legacy.id, { approve: true })).rejects.toMatchObject({
        code: "EXTENSION_STALE"
      });
      expect(await prisma.payment.count({ where: { rentalId: rental.id, purpose: "EXTENSION" } })).toBe(1);
    });

    it("rechecks license validity at request and approval time", async () => {
      const { rental, newReturnAt } = await fixture();
      const license = await prisma.customerDocument.findFirstOrThrow({
        where: { userId: actors.CUSTOMER.id, type: "DRIVER_LICENSE" }
      });
      try {
        await prisma.customerDocument.update({
          where: { id: license.id },
          data: { expiresAt: new Date(newReturnAt.getTime() - 1) }
        });
        await expect(requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt })).rejects.toMatchObject({
          code: "KYC_NOT_APPROVED"
        });
        expect(await prisma.rentalExtension.count({ where: { rentalId: rental.id } })).toBe(0);
        await prisma.customerDocument.update({
          where: { id: license.id },
          data: { expiresAt: license.expiresAt }
        });
        const extension = await requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt });
        await prisma.customerDocument.update({ where: { id: license.id }, data: { status: "REJECTED" } });
        await expect(reviewExtension(actors.OWNER.id, extension.id, { approve: true })).rejects.toMatchObject(
          { code: "KYC_NOT_APPROVED" }
        );
        await expectUnchanged(rental, extension.id);
      } finally {
        await prisma.customerDocument.update({
          where: { id: license.id },
          data: { expiresAt: license.expiresAt, status: license.status }
        });
      }
    });

    it("rolls back approval, schedule and fees when wallet funds are insufficient", async () => {
      const { rental, newReturnAt } = await fixture();
      const extension = await requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt });
      const wallet = await prisma.customerWallet.findUniqueOrThrow({ where: { userId: actors.CUSTOMER.id } });
      try {
        await prisma.customerWallet.update({ where: { id: wallet.id }, data: { availableBalance: 0 } });
        await expect(reviewExtension(actors.OWNER.id, extension.id, { approve: true })).rejects.toMatchObject(
          { code: "WALLET_INSUFFICIENT_BALANCE" }
        );
        await expectUnchanged(rental, extension.id);
        expect(
          (await prisma.customerWallet.findUniqueOrThrow({ where: { id: wallet.id } })).heldBalance.toString()
        ).toBe(wallet.heldBalance.toString());
      } finally {
        await prisma.customerWallet.update({
          where: { id: wallet.id },
          data: { availableBalance: wallet.availableBalance }
        });
      }
    });

    it("rejects approval after checkout but allows rejecting the pending request", async () => {
      const { rental, newReturnAt } = await fixture();
      const extension = await requestExtension(rental.id, actors.CUSTOMER.id, { newReturnAt });
      await prisma.rentalBooking.update({ where: { id: rental.id }, data: { status: "RETURN_INSPECTION" } });
      await expect(reviewExtension(actors.OWNER.id, extension.id, { approve: true })).rejects.toMatchObject({
        code: "EXTENSION_INVALID_STATUS"
      });
      await expectUnchanged(rental, extension.id);
      expect((await reviewExtension(actors.OWNER.id, extension.id, { approve: false })).status).toBe(
        "REJECTED"
      );
    });

    it("blocks both handover paths when KYC is revoked after preparing the inspection", async () => {
      const { rental } = await fixture();
      await prisma.rentalBooking.update({ where: { id: rental.id }, data: { status: "CONFIRMED" } });
      const inspection = { odometerKm: 1000, fuelLevelPct: 100, photos: [] };
      await submitCheckIn(rental.id, actors.OWNER.id, "OWNER", inspection);
      const license = await prisma.customerDocument.findFirstOrThrow({
        where: { userId: actors.CUSTOMER.id, type: "DRIVER_LICENSE" }
      });
      try {
        await prisma.customerDocument.update({ where: { id: license.id }, data: { status: "REJECTED" } });
        await expect(
          submitCheckIn(rental.id, actors.OWNER.id, "OWNER", {
            ...inspection,
            pin: rentalStartPin(rental.id)
          })
        ).rejects.toMatchObject({ code: "KYC_NOT_APPROVED" });
        await expect(
          customerConfirmCheckIn(rental.id, actors.CUSTOMER.id, rentalStartPin(rental.id))
        ).rejects.toMatchObject({ code: "KYC_NOT_APPROVED" });
        expect((await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } })).status).toBe(
          "READY_FOR_HANDOVER"
        );
        expect(
          (
            await prisma.rentalInspection.findUniqueOrThrow({
              where: { rentalId_type: { rentalId: rental.id, type: "CHECK_IN" } }
            })
          ).customerConfirmedAt
        ).toBeNull();
      } finally {
        await prisma.customerDocument.update({ where: { id: license.id }, data: { status: license.status } });
      }
    });

    it.each(["global", "per-user"])(
      "does not exceed the %s promotion limit with concurrent bookings on different vehicles",
      async (limit) => {
        const promotion = await prisma.promotion.create({
          data: {
            code: `IT-${randomUUID()}`.toUpperCase(),
            name: `${runId} limit`,
            type: "FIXED_AMOUNT",
            value: 10_000,
            usageLimit: limit === "global" ? 1 : 10,
            perUserLimit: limit === "per-user" ? 1 : 10,
            startsAt: new Date(Date.now() - 86_400_000),
            endsAt: new Date(Date.now() + 365 * 86_400_000)
          }
        });
        tracked.promotionIds.push(promotion.id);
        const pickupAt = new Date(Date.now() + (200 + sequence++ * 4) * 86_400_000);
        const results = await Promise.allSettled(
          [partnerVehicleId, platformVehicleId].map((vehicleId) =>
            createRental(actors.CUSTOMER.id, {
              vehicleId,
              pickupAt,
              returnAt: new Date(pickupAt.getTime() + 86_400_000),
              rentalMode: "SELF_DRIVE",
              pickupMethod: "SELF_PICKUP",
              paymentMethod: "CASH",
              promotionCode: promotion.code
            }).then((created) => {
              tracked.rentalIds.push(created.id);
              return created;
            })
          )
        );
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({
          code: limit === "global" ? "PROMOTION_USAGE_LIMIT_REACHED" : "PROMOTION_USER_LIMIT_REACHED"
        });
        expect(await prisma.promotionUsage.count({ where: { promotionId: promotion.id } })).toBe(1);
        expect(await prisma.rentalBooking.count({ where: { promotionId: promotion.id } })).toBe(1);
      }
    );
  });

  it("revokes every access/refresh session and reset token after password change, without affecting another user", async () => {
    const actor = await createUser("CUSTOMER", 80, await bcrypt.hash(password, 4), true);
    const first = await request(app).post("/api/auth/login").send({ phone: actor.phone, password });
    const second = await request(app).post("/api/auth/login").send({ phone: actor.phone, password });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const tokens = [first.body.data.tokens, second.body.data.tokens];
    const header = { Authorization: `Bearer ${tokens[0].accessToken}` };
    const wrong = await request(app)
      .post("/api/auth/change-password")
      .set(header)
      .send({ currentPassword: "Wrong@123", newPassword: "NewPassword@123" });
    expect(wrong.status).toBe(401);
    expect(await prisma.authSession.count({ where: { userId: actor.id } })).toBe(2);
    const forgot = await request(app).post("/api/auth/forgot-password").send({ identifier: actor.phone });
    const changed = await request(app)
      .post("/api/auth/change-password")
      .set(header)
      .send({ currentPassword: password, newPassword: "NewPassword@123" });
    expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    expect(changed.body.data).toEqual({ changed: true });
    expect(await prisma.authSession.count({ where: { userId: actor.id } })).toBe(0);
    for (const token of tokens) {
      expect(
        (
          await request(app)
            .get("/api/auth/me")
            .set({ Authorization: `Bearer ${token.accessToken}` })
        ).status
      ).toBe(401);
      expect(
        (await request(app).post("/api/auth/refresh-token").send({ refreshToken: token.refreshToken })).status
      ).toBe(401);
    }
    expect(
      (
        await request(app)
          .post("/api/auth/reset-password")
          .send({ token: forgot.body.data.resetToken, password: "Another@123" })
      ).status
    ).toBe(422);
    expect((await request(app).post("/api/auth/login").send({ phone: actor.phone, password })).status).toBe(
      401
    );
    expect(
      (await request(app).post("/api/auth/login").send({ phone: actor.phone, password: "NewPassword@123" }))
        .status
    ).toBe(200);
    expect((await request(app).get("/api/auth/me").set(auth(actors.CUSTOMER))).status).toBe(200);
  });

  it("enforces ADMIN, OWNER, DRIVER and CUSTOMER boundaries", async () => {
    expect((await request(app).get("/api/admin/users").set(auth(actors.ADMIN))).status).toBe(200);
    expect((await request(app).get("/api/admin/dashboard").set(auth(actors.ADMIN))).status).toBe(200);
    expect((await request(app).get("/api/admin/rentals").set(auth(actors.ADMIN))).status).toBe(200);
    expect((await request(app).get("/api/admin/payments").set(auth(actors.ADMIN))).status).toBe(200);
    expect((await request(app).get("/api/admin/refunds").set(auth(actors.ADMIN))).status).toBe(200);
    expect((await request(app).get("/api/admin/expenses").set(auth(actors.ADMIN))).status).toBe(200);
    expect((await request(app).get("/api/admin/support/tickets").set(auth(actors.ADMIN))).status).toBe(200);
    expect((await request(app).get("/api/safety/sos").set(auth(actors.ADMIN))).status).toBe(200);
    expect(
      (await request(app).get(`/api/payments/rentals/${refundRentalId}`).set(auth(actors.ADMIN))).status
    ).toBe(200);

    expect((await request(app).get("/api/owners/me/wallet").set(auth(actors.OWNER))).status).toBe(200);
    expect((await request(app).get("/api/customers/me/wallet").set(auth(actors.OWNER))).status).toBe(403);

    expect((await request(app).get(`/api/rentals/${refundRentalId}`).set(auth(actors.CUSTOMER))).status).toBe(
      200
    );
    expect(
      (await request(app).get(`/api/rentals/${otherCustomerRentalId}`).set(auth(actors.CUSTOMER))).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/payments/rentals/${refundRentalId}`).set(auth(actors.CUSTOMER))).status
    ).toBe(200);
    expect(
      (await request(app).get(`/api/payments/rentals/${refundRentalId}`).set(auth(secondCustomer))).status
    ).toBe(404);
    expect((await request(app).get("/api/admin/rentals").set(auth(actors.CUSTOMER))).status).toBe(403);

    expect(
      (await request(app).get(`/api/rentals/${driverOwnedRentalId}`).set(auth(actors.DRIVER))).status
    ).toBe(200);
    expect((await request(app).get(`/api/rentals/${refundRentalId}`).set(auth(actors.DRIVER))).status).toBe(
      403
    );
    expect((await request(app).get("/api/drivers/me/wallet").set(auth(actors.DRIVER))).status).toBe(200);
  });

  it("credits a customer top-up once when the same provider webhook is delivered twice", async () => {
    const before = await request(app).get("/api/customers/me/wallet").set(auth(actors.CUSTOMER));
    expect(before.status).toBe(200);
    const initialAvailable = Number(before.body.data.availableBalance);

    const topUp = await request(app)
      .post("/api/customers/me/wallet/top-ups")
      .set(auth(actors.CUSTOMER))
      .send({ amount: 250_000 });
    expect(topUp.status, JSON.stringify(topUp.body)).toBe(201);
    tracked.topUpIds.push(topUp.body.data.id as string);

    const transaction = {
      transactionId: `${runId}-topup`,
      reference: topUp.body.data.paymentReference as string,
      amount: 250_000,
      paidAt: new Date().toISOString()
    };
    tracked.providerTransactionIds.push(transaction.transactionId);
    const payload = { ...transaction, signature: signVietQrWebhook(transaction) };

    const firstWebhook = await request(app).post("/api/payments/vietqr/ipn").send(payload);
    expect(firstWebhook.status, JSON.stringify(firstWebhook.body)).toBe(200);
    expect(firstWebhook.body.data).toMatchObject({ classification: "EXACT", kind: "TOP_UP" });
    tracked.webhookEventIds.push(firstWebhook.body.data.eventId as string);

    const duplicateWebhook = await request(app).post("/api/payments/vietqr/ipn").send(payload);
    expect(duplicateWebhook.status, JSON.stringify(duplicateWebhook.body)).toBe(200);
    expect(duplicateWebhook.body.data).toMatchObject({ duplicate: true, classification: "DUPLICATE" });

    const after = await request(app).get("/api/customers/me/wallet").set(auth(actors.CUSTOMER));
    expect(Number(after.body.data.availableBalance)).toBe(initialAvailable + 250_000);
  });

  it("runs Model A (PARTNER + SELF_DRIVE): KYC enforcement, deposit hold, overlap lock, Check-in PIN, Check-out extra charges, dispute resolution, VAT + withholding settlement, and invoice", async () => {
    const pickupAt = new Date(Date.now() + 2 * 86_400_000);
    const returnAt = new Date(pickupAt.getTime() + 24 * 3_600_000);

    // Unverified second customer cannot book SELF_DRIVE
    const kycBlocked = await request(app).post("/api/rentals").set(auth(secondCustomer)).send({
      vehicleId: partnerVehicleId,
      pickupAt,
      returnAt,
      rentalMode: "SELF_DRIVE",
      pickupMethod: "SELF_PICKUP",
      paymentMethod: "WALLET"
    });
    expect(kycBlocked.status).toBe(422);
    expect(kycBlocked.body.error.code).toBe("KYC_NOT_APPROVED");

    // Verified customer books PARTNER vehicle (SELF_DRIVE)
    const created = await request(app)
      .post("/api/rentals")
      .set(auth(actors.CUSTOMER))
      .send({
        vehicleId: partnerVehicleId,
        pickupAt,
        returnAt,
        rentalMode: "SELF_DRIVE",
        pickupMethod: "DELIVERY",
        deliveryPoint: { address: "45 Nguyen Hue, Quan 1", lat: 10.774, lng: 106.703 },
        includeTripInsurance: true,
        paymentMethod: "WALLET"
      });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const rentalId = created.body.data.id as string;
    tracked.rentalIds.push(rentalId);
    expect(created.body.data.status).toBe("PENDING_CONFIRMATION");
    const startPin = created.body.data.startPin as string;
    expect(startPin).toMatch(/^\d{4}$/);

    // Overlapping window rejected (even within bufferMinutes)
    const conflict = await request(app)
      .post("/api/rentals")
      .set(auth(actors.CUSTOMER))
      .send({
        vehicleId: partnerVehicleId,
        pickupAt: new Date(returnAt.getTime() + 15 * 60_000),
        returnAt: new Date(returnAt.getTime() + 4 * 3_600_000),
        rentalMode: "SELF_DRIVE",
        pickupMethod: "SELF_PICKUP",
        paymentMethod: "WALLET"
      });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("VEHICLE_SCHEDULE_CONFLICT");

    // Owner confirms rental
    const confirmed = await request(app)
      .post(`/api/owners/rentals/${rentalId}/confirm`)
      .set(auth(actors.OWNER))
      .send({ approve: true });
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
    expect(confirmed.body.data.status).toBe("CONFIRMED");

    // Wrong PIN rejected
    const wrongPin = await request(app)
      .post(`/api/owners/rentals/${rentalId}/check-in`)
      .set(auth(actors.OWNER))
      .send({
        odometerKm: 12_000,
        fuelLevelPct: 100,
        pin: startPin === "0000" ? "0001" : "0000",
        photos: []
      });
    expect(wrongPin.status).toBe(422);
    expect(wrongPin.body.error.code).toBe("RENTAL_PIN_INVALID");

    // Owner submits check-in without PIN -> Customer confirms with PIN
    const checkIn = await request(app)
      .post(`/api/owners/rentals/${rentalId}/check-in`)
      .set(auth(actors.OWNER))
      .send({ odometerKm: 12_000, fuelLevelPct: 100, conditionNotes: "Sach se", photos: [] });
    expect(checkIn.status).toBe(200);
    expect(checkIn.body.data.status).toBe("READY_FOR_HANDOVER");

    const handOver = await request(app)
      .post(`/api/rentals/${rentalId}/confirm-checkin`)
      .set(auth(actors.CUSTOMER))
      .send({ pin: startPin });
    expect(handOver.status, JSON.stringify(handOver.body)).toBe(200);
    expect(handOver.body.data.status).toBe("IN_RENTAL");

    // Owner checks out with taxable cleaning fee + passthrough traffic toll
    const checkOut = await request(app)
      .post(`/api/owners/rentals/${rentalId}/check-out`)
      .set(auth(actors.OWNER))
      .send({
        odometerKm: 12_180,
        fuelLevelPct: 95,
        extraCharges: [
          {
            category: "CLEANING_FEE",
            description: "Ve sinh noi that",
            quantity: 1,
            unitPrice: 150_000,
            taxable: true,
            beneficiary: "OWNER"
          },
          {
            category: "TOLL_AND_FINE",
            description: "Phi cao toc VETC",
            quantity: 1,
            unitPrice: 100_000,
            taxable: false,
            beneficiary: "OWNER"
          }
        ]
      });
    expect(checkOut.status, JSON.stringify(checkOut.body)).toBe(200);
    expect(checkOut.body.data.status).toBe("RETURN_INSPECTION");
    const cleaningCharge = (checkOut.body.data.extraCharges as { id: string; category: string }[]).find(
      (c) => c.category === "CLEANING_FEE"
    );
    expect(cleaningCharge).toBeDefined();
    const chargeId = cleaningCharge!.id;

    // Customer disputes cleaning fee -> Admin resolves with adjusted amount 100_000 -> Settlement completes!
    const disputed = await request(app)
      .post(`/api/rentals/${rentalId}/dispute`)
      .set(auth(actors.CUSTOMER))
      .send({ reason: "Phi ve sinh cao", chargeIds: [chargeId] });
    expect(disputed.status).toBe(200);
    expect(disputed.body.data.status).toBe("DISPUTED");

    const resolved = await request(app)
      .post(`/api/admin/rentals/${rentalId}/resolve-dispute`)
      .set(auth(actors.ADMIN))
      .send({
        note: "Giam phi ve sinh xuong 100k",
        resolutions: [{ chargeId, status: "RESOLVED", adjustedAmount: 100_000 }]
      });
    expect(resolved.status, JSON.stringify(resolved.body)).toBe(200);
    expect(resolved.body.data.status).toBe("COMPLETED");
    // 100k adjusted cleaning + 100k passthrough toll + 75k auto fuel shortage (5% * 15k) = 275k
    expect(Number(resolved.body.data.depositDeductedAmount)).toBe(275_000);
    expect(Number(resolved.body.data.depositRefundedAmount)).toBe(4_725_000);
    expect(Number(resolved.body.data.platformGrossRevenue)).toBeGreaterThan(0);
    expect(Number(resolved.body.data.withholdingTaxAmount)).toBeGreaterThan(0);
    expect(Number(resolved.body.data.partnerNetAmount)).toBeGreaterThan(0);

    const invoice = await request(app).get(`/api/rentals/${rentalId}/invoice`).set(auth(actors.CUSTOMER));
    expect(invoice.status).toBe(200);
    expect(invoice.body.data.invoiceNumber).toMatch(/^GRT\d{8}-/);
  });

  it("runs Model B/C (PLATFORM + WITH_DRIVER): driver assignment, check-in/out, expenses, and financial CSV", async () => {
    const pickupAt = new Date(Date.now() + 5 * 86_400_000);
    const returnAt = new Date(pickupAt.getTime() + 4 * 3_600_000);

    const created = await request(app).post("/api/rentals").set(auth(secondCustomer)).send({
      vehicleId: platformVehicleId,
      pickupAt,
      returnAt,
      rentalMode: "WITH_DRIVER",
      pickupMethod: "SELF_PICKUP",
      paymentMethod: "CASH"
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const rentalId = created.body.data.id as string;
    tracked.rentalIds.push(rentalId);
    const startPin = created.body.data.startPin as string;
    expect(created.body.data.status).toBe("CONFIRMED");
    expect(Number(created.body.data.securityDepositAmount)).toBe(0);

    const assigned = await request(app)
      .post(`/api/admin/rentals/${rentalId}/assign-driver`)
      .set(auth(actors.ADMIN))
      .send({ driverId: driverProfileId });
    expect(assigned.status, JSON.stringify(assigned.body)).toBe(200);
    expect(assigned.body.data.status).toBe("DRIVER_ASSIGNED");

    const accepted = await request(app)
      .post(`/api/drivers/rentals/${rentalId}/accept`)
      .set(auth(actors.DRIVER));
    expect(accepted.status).toBe(200);

    const checkIn = await request(app)
      .post(`/api/drivers/rentals/${rentalId}/check-in`)
      .set(auth(actors.DRIVER))
      .send({ odometerKm: 5000, fuelLevelPct: 90, pin: startPin, photos: [] });
    expect(checkIn.status, JSON.stringify(checkIn.body)).toBe(200);
    expect(checkIn.body.data.status).toBe("IN_RENTAL");

    const checkOut = await request(app)
      .post(`/api/drivers/rentals/${rentalId}/check-out`)
      .set(auth(actors.DRIVER))
      .send({ odometerKm: 5050, fuelLevelPct: 88, extraCharges: [] });
    expect(checkOut.status, JSON.stringify(checkOut.body)).toBe(200);
    expect(checkOut.body.data.status).toBe("RETURN_INSPECTION");

    const settled = await request(app)
      .post(`/api/rentals/${rentalId}/confirm-return`)
      .set(auth(secondCustomer));
    expect(settled.status, JSON.stringify(settled.body)).toBe(200);
    expect(settled.body.data.status).toBe("COMPLETED");
    expect(Number(settled.body.data.driverNetAmount)).toBeGreaterThan(0);

    const expense = await request(app).post("/api/admin/expenses").set(auth(actors.ADMIN)).send({
      vehicleId: platformVehicleId,
      rentalId,
      category: "VEHICLE_CLEANING",
      amount: 50_000,
      description: "Rua xe sau chuyen"
    });
    expect(expense.status, JSON.stringify(expense.body)).toBe(201);
    tracked.expenseIds.push(expense.body.data.id as string);

    const day = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
    const csvRes = await request(app)
      .get(`/api/admin/reports/finance.csv?period=day&date=${day}`)
      .set(auth(actors.ADMIN));
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain("PLATFORM_GROSS_REVENUE");
    expect(csvRes.text).toContain("OUTPUT_VAT");
    expect(csvRes.text).toContain("OPERATING_EXPENSES");
    expect(csvRes.text).toContain("NET_PROFIT");
  });

  it("approves and rejects refunds without double-crediting customer wallet buckets", async () => {
    const walletBefore = await prisma.customerWallet.findUnique({ where: { userId: actors.CUSTOMER.id } });
    const availableBefore = Number(walletBefore?.availableBalance ?? 0);

    const requested = await request(app)
      .post(`/api/payments/rentals/${refundRentalId}/refunds`)
      .set(auth(actors.CUSTOMER))
      .send({ amount: 50_000, reason: "Integration approved refund" });
    expect(requested.status, JSON.stringify(requested.body)).toBe(201);
    const approvedRefundId = requested.body.data.id as string;

    const approved = await request(app)
      .post(`/api/admin/refunds/${approvedRefundId}/approve`)
      .set(auth(actors.ADMIN));
    expect(approved.status, JSON.stringify(approved.body)).toBe(200);

    const afterApproval = await prisma.customerWallet.findUniqueOrThrow({
      where: { userId: actors.CUSTOMER.id }
    });
    expect(Number(afterApproval.availableBalance)).toBe(availableBefore + 50_000);
    expect(Number(afterApproval.pendingSettlement)).toBe(0);

    const duplicateApproval = await request(app)
      .post(`/api/admin/refunds/${approvedRefundId}/approve`)
      .set(auth(actors.ADMIN));
    expect(duplicateApproval.status).toBe(409);
  });

  it("approves and rejects withdrawals for Owner & Driver while preserving wallet ledger invariants", async () => {
    const ownerWithdraw = await request(app).post("/api/owners/me/withdrawals").set(auth(actors.OWNER)).send({
      amount: 100_000,
      bankCode: "VCB",
      accountNumber: "123456789",
      accountName: "Integration Owner"
    });
    expect(ownerWithdraw.status, JSON.stringify(ownerWithdraw.body)).toBe(201);
    const approvedOwner = await request(app)
      .post(`/api/admin/withdrawals/${ownerWithdraw.body.data.id}/approve`)
      .set(auth(actors.ADMIN));
    expect(approvedOwner.status, JSON.stringify(approvedOwner.body)).toBe(200);

    const ownerWallet = await prisma.ownerWallet.findUniqueOrThrow({ where: { ownerId: ownerProfileId } });
    const ownerLedger = await prisma.ownerWalletTransaction.aggregate({
      where: { walletId: ownerWallet.id },
      _sum: { availableDelta: true, heldDelta: true }
    });
    expect(Number(ownerWallet.availableBalance)).toBe(Number(ownerLedger._sum.availableDelta ?? 0));
    expect(Number(ownerWallet.heldBalance)).toBe(Number(ownerLedger._sum.heldDelta ?? 0));

    const driverWithdraw = await request(app)
      .post("/api/drivers/me/withdrawals")
      .set(auth(actors.DRIVER))
      .send({
        amount: 50_000,
        bankCode: "ACB",
        accountNumber: "987654321",
        accountName: "Integration Driver"
      });
    expect(driverWithdraw.status).toBe(201);
    const rejectedDriver = await request(app)
      .post(`/api/admin/withdrawals/${driverWithdraw.body.data.id}/reject`)
      .set(auth(actors.ADMIN))
      .send({ reason: "Rejection check" });
    expect(rejectedDriver.status).toBe(200);
  });

  it("protects notifications, safety center, support tickets, and single-use password reset", async () => {
    const created = await createNotification({
      userId: actors.CUSTOMER.id,
      title: "Integration notification",
      body: "Owned by primary customer",
      data: { url: "/customer" }
    });
    const inbox = await request(app).get("/api/notifications?limit=10").set(auth(actors.CUSTOMER));
    expect(inbox.status).toBe(200);
    expect(inbox.body.data.items.some((i: { id: string }) => i.id === created.id)).toBe(true);

    const shared = await request(app)
      .post(`/api/safety/rentals/${refundRentalId}/share`)
      .set(auth(actors.CUSTOMER))
      .send({ expiresInHours: 2 });
    expect(shared.status, JSON.stringify(shared.body)).toBe(201);
    const publicView = await request(app).get(`/api/safety/share/${shared.body.data.token}`);
    expect(publicView.status).toBe(200);
    expect(JSON.stringify(publicView.body)).not.toContain(actors.CUSTOMER.phone);

    const sos = await request(app)
      .post("/api/safety/sos")
      .set(auth(actors.CUSTOMER))
      .send({ rentalId: refundRentalId, lat: 10.77, lng: 106.7, message: "Integration SOS" });
    expect(sos.status, JSON.stringify(sos.body)).toBe(201);
    expect(
      (
        await request(app)
          .patch(`/api/safety/sos/${sos.body.data.id}`)
          .set(auth(actors.ADMIN))
          .send({ status: "RESOLVED" })
      ).status
    ).toBe(200);

    const ticket = await request(app).post("/api/support/tickets").set(auth(actors.CUSTOMER)).send({
      rentalId: refundRentalId,
      subject: "Support ticket",
      description: "Need support with invoice",
      priority: "HIGH"
    });
    expect(ticket.status, JSON.stringify(ticket.body)).toBe(201);
    expect(
      (await request(app).get(`/api/support/tickets/${ticket.body.data.id}`).set(auth(secondCustomer))).status
    ).toBe(403);

    const forgot = await request(app)
      .post("/api/auth/forgot-password")
      .send({ identifier: secondCustomer.phone });
    expect(forgot.status).toBe(200);
    const reset = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: forgot.body.data.resetToken, password: "Changed@123" });
    expect(reset.status).toBe(200);
    expect((await request(app).get("/api/rentals").set(auth(secondCustomer))).status).toBe(401);
    expect(
      (
        await request(app)
          .post("/api/auth/login")
          .send({ phone: secondCustomer.phone, password: "Changed@123" })
      ).status
    ).toBe(200);
  });
});
