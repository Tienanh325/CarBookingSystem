import { processRentalPdfs } from "../../src/modules/rentals/rental-pdf.service";
import { readPdf } from "../read-pdf";
import { createServer } from "node:http";
import { once } from "node:events";
import { gzipSync } from "node:zlib";
import { io as socketClient } from "socket.io-client";
import * as redisConfig from "../../src/config/redis";
import * as authService from "../../src/modules/auth/auth.service";
import { registerSocketServer, emitToRental, emitRentalUpdate } from "../../src/realtime/socket";
import { requireCurrentDossier } from "../../src/modules/vehicles/vehicle-dossier";
import * as objectStorage from "../../src/integrations/object-storage.service";
import { vi } from "vitest";
import "dotenv/config";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { env } from "../../src/config/env";
import { prisma } from "../../src/config/prisma";
import { createNotification } from "../../src/modules/notifications/notification.service";
import { activateRentalAfterPaymentTx, signVietQrWebhook } from "../../src/modules/payments/payment.service";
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
import { processOperationDeadlines } from "../../src/modules/rentals/rental-operations.service";
import { holdCustomerWallet } from "../../src/modules/wallets/wallet.service";

const databaseConfigured = Boolean(process.env.DATABASE_URL?.trim());
const integrationDescribe = databaseConfigured ? describe.sequential : describe.skip;
const app = createApp();
const evidenceKeys: string[] = [];
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  "base64"
);
async function sendEvidence(actor: Actor, path: string) {
  const res = await request(app).post(path).set(auth(actor)).set("Content-Type", "image/png").send(png);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  evidenceKeys.push(res.body.data.key);
  return res.body.data;
}
async function photos(id: string, role: "ADMIN" | "DRIVER" | "OWNER", stage = "CHECK_IN") {
  const prefix = role === "ADMIN" ? "admin" : role === "OWNER" ? "owners" : "drivers";
  return [
    {
      ...(await sendEvidence(actors[role], "/api/" + prefix + "/rentals/" + id + "/photos/" + stage)),
      angle: "EXTERIOR"
    }
  ];
}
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
  status: "COMPLETED" | "CONFIRMED" | "PENDING_PAYMENT";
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
    if (process.env.TEST_LOCAL_INTEGRATIONS !== "1") {
      vi.spyOn(objectStorage, "putEvidence").mockResolvedValue();
      vi.spyOn(objectStorage, "verifyUploadedDocument").mockResolvedValue();
    } else expect(new URL(env.objectStorageEndpoint!).hostname).toBe("127.0.0.1");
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
        vi.restoreAllMocks();
        if (process.env.TEST_LOCAL_INTEGRATIONS === "1" && evidenceKeys.length) {
          const { DeleteObjectCommand, S3Client } = await import("@aws-sdk/client-s3");
          const client = new S3Client({
            endpoint: env.objectStorageEndpoint,
            region: env.objectStorageRegion,
            forcePathStyle: true,
            credentials: {
              accessKeyId: env.objectStorageAccessKey!,
              secretAccessKey: env.objectStorageSecretKey!
            }
          });
          try {
            for (const Key of evidenceKeys)
              await client.send(new DeleteObjectCommand({ Bucket: env.objectStorageBucket, Key }));
          } finally {
            client.destroy();
          }
        }
      }
    }
  });

  it("requires real vehicle files, handles rejection, resubmission and approval", async () => {
    const result = await request(app)
      .post("/api/owners/me/vehicles")
      .set(auth(actors.OWNER))
      .send({
        vehicleTypeId,
        plateNumber: "IT-" + randomUUID().slice(0, 8),
        brand: "Test",
        model: "Docs",
        hourlyRate: 120000,
        dailyRate: 660000,
        pickupAddress: "Cầu Giấy, Hà Nội",
        pickupLat: 21.03,
        pickupLng: 105.79
      });
    expect(result.status).toBe(201);
    const id = result.body.data.id;
    tracked.vehicleIds.push(id);
    const path = "/api/owners/me/vehicles/" + id;
    const post = (suffix: string, data: object) =>
      request(app)
        .post(path + "/" + suffix)
        .set(auth(actors.OWNER))
        .send(data);
    const approve = () =>
      request(app)
        .patch("/api/admin/vehicles/" + id + "/review")
        .set(auth(actors.ADMIN))
        .send({ status: "APPROVED" });
    const upload = (type: string) => sendEvidence(actors.OWNER, path + "/files/" + type);
    expect((await approve()).status).toBe(422);
    expect(
      (
        await request(app)
          .post(path + "/files/IMAGE")
          .set(auth(actors.OWNER))
          .set("Content-Type", "image/png")
          .send(Buffer.from("not an image"))
      ).status
    ).toBe(422);
    const reject = await request(app)
      .patch("/api/admin/vehicles/" + id + "/review")
      .set(auth(actors.ADMIN))
      .send({ status: "REJECTED", reason: "Cần bổ sung ảnh xe" });
    expect(reject.status).toBe(200);
    const list = await request(app).get("/api/owners/me/vehicles").set(auth(actors.OWNER));
    expect(list.body.data.find((v: { id: string }) => v.id === id).vehicleRejectionReason).toBe(
      "Cần bổ sung ảnh xe"
    );
    const image = await upload("IMAGE");
    expect((await post("images", { upload: image })).status).toBe(201);
    expect((await approve()).status).toBe(422);
    expect((await post("documents", { type: "VEHICLE_REGISTRATION", upload: image })).status).toBe(422);
    const review = (docId: string, status: string, reason?: string) =>
      request(app)
        .patch("/api/admin/vehicle-documents/" + docId + "/review")
        .set(auth(actors.ADMIN))
        .send({ status, reason });
    for (const type of ["VEHICLE_REGISTRATION", "INSPECTION", "INSURANCE"]) {
      const submit = async () =>
        post("documents", { type, upload: await upload(type), expiresAt: new Date(Date.now() + 86400000) });
      let doc = await submit();
      expect(doc.status, JSON.stringify(doc.body)).toBe(201);
      if (type === "INSPECTION") {
        expect((await review(doc.body.data.id, "REJECTED")).status).toBe(422);
        expect((await review(doc.body.data.id, "REJECTED", "Ảnh bị mờ")).status).toBe(200);
        const old = doc.body.data.id;
        doc = await submit();
        expect(doc.status).toBe(201);
        expect((await review(old, "APPROVED")).status).toBe(409);
      }
      expect((await review(doc.body.data.id, "APPROVED")).status).toBe(200);
    }
    expect((await approve()).status).toBe(200);
    await expect(requireCurrentDossier(prisma, id, new Date())).resolves.toBeUndefined();
    await expect(requireCurrentDossier(prisma, id, new Date(Date.now() + 172800000))).rejects.toMatchObject({
      code: "VEHICLE_DOCUMENTS_INVALID"
    });
  });
  for (const [role, path] of [
    ["OWNER", "/api/owners/me/vehicles"],
    ["ADMIN", "/api/admin/vehicles"]
  ] as const) {
    it(role + " stores depot coordinates together and preserves unrelated fields on edit", async () => {
      const user = actors[role];
      const vehicle = {
        vehicleTypeId,
        plateNumber: "IT-" + randomUUID().slice(0, 8),
        brand: "Test",
        model: "Pickup",
        hourlyRate: 120000,
        dailyRate: 600000,
        year: 2022,
        supportsDelivery: false,
        bufferMinutes: 105,
        pickupAddress: "Cầu Giấy, Hà Nội",
        pickupLat: 21.0362,
        pickupLng: 105.7906
      };
      const created = await request(app).post(path).set(auth(user)).send(vehicle);
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      const id = created.body.data.id;
      tracked.vehicleIds.push(id);
      const edit = (payload: object) =>
        request(app)
          .patch(path + "/" + id)
          .set(auth(user))
          .send(payload);
      expect([400, 422]).toContain((await edit({ pickupAddress: "Hải Châu, Đà Nẵng" })).status);
      const original = await prisma.vehicle.findUniqueOrThrow({ where: { id } });
      expect(Number(original.pickupLat)).toBe(vehicle.pickupLat);
      expect(original.pickupAddress).toBe(vehicle.pickupAddress);
      expect(
        (await edit({ pickupAddress: "Hải Châu, Đà Nẵng", pickupLat: 16.0544, pickupLng: 108.2022 })).status
      ).toBe(200);
      expect((await edit({ dailyRate: 650000 })).status).toBe(200);
      const saved = await prisma.vehicle.findUniqueOrThrow({ where: { id } });
      expect([Number(saved.pickupLat), Number(saved.pickupLng)]).toEqual([16.0544, 108.2022]);
      expect(saved).toMatchObject({
        year: 2022,
        supportsDelivery: false,
        bufferMinutes: 105,
        isActive: true
      });
    });
  }
  describe("integration configuration", () => {
    it("exposes only public push settings and scopes unsubscribe to the owner", async () => {
      const base = "/api/notifications/push";
      const path = base + "/subscriptions";
      const customer = auth(actors.CUSTOMER);
      const config = await request(app)
        .get(base + "/config")
        .set(customer)
        .expect(200);
      expect(config.body.data).toEqual({
        enabled: Boolean(process.env.WEB_PUSH_PUBLIC_KEY),
        publicKey: process.env.WEB_PUSH_PUBLIC_KEY || null
      });
      const endpoint = "https://push.example.invalid/" + randomUUID();
      const body = { endpoint, keys: { p256dh: randomUUID(), auth: randomUUID() } };
      await request(app).post(path).send(body).expect(401);
      if (!config.body.data.enabled) {
        await request(app).post(path).set(customer).send(body).expect(503);
        return;
      }
      try {
        for (let i = 0; i < 2; i++) await request(app).post(path).set(customer).send(body).expect(200);
        const other = await request(app).delete(path).set(auth(actors.ADMIN)).send({ endpoint }).expect(200);
        expect(other.body.data.removed).toBe(0);
        const own = await request(app).delete(path).set(customer).send({ endpoint }).expect(200);
        expect(own.body.data.removed).toBe(1);
      } finally {
        await prisma.pushSubscription.deleteMany({ where: { endpoint } });
      }
    });

    it.skipIf(process.env.TEST_LOCAL_INTEGRATIONS !== "1")(
      "requires an uploaded file for KYC approval",
      async () => {
        const { DeleteObjectCommand, S3Client } = await import("@aws-sdk/client-s3");
        expect(new URL(env.objectStorageEndpoint!).hostname).toBe("127.0.0.1");
        const storage = new S3Client({
          endpoint: env.objectStorageEndpoint,
          region: env.objectStorageRegion,
          forcePathStyle: env.objectStorageForcePathStyle,
          credentials: {
            accessKeyId: env.objectStorageAccessKey!,
            secretAccessKey: env.objectStorageSecretKey!
          }
        });
        const file = Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
          "base64"
        );
        const result = await request(app)
          .post("/api/customers/me/documents/upload-url")
          .set(auth(actors.CUSTOMER))
          .send({
            type: "IDENTITY",
            documentNumber: "TEST44",
            fileName: "test.png",
            mimeType: "image/png",
            fileSize: file.length
          })
          .expect(201);
        const { document, uploadUrl } = result.body.data;
        const path = "/api/admin/kyc/" + document.id;
        const approve = () =>
          request(app)
            .patch(path + "/review")
            .set(auth(actors.ADMIN))
            .send({ status: "APPROVED" });
        try {
          await approve().expect(409);
          const put = await fetch(uploadUrl, {
            method: "PUT",
            body: file,
            headers: { "Content-Type": "image/png", "If-None-Match": "*", Origin: "http://127.0.0.1:5173" }
          });
          expect(put.ok).toBe(true);
          expect(put.headers.get("access-control-allow-origin")).toBe("http://127.0.0.1:5173");
          await approve().expect(200);
          await request(app)
            .get(path + "/download-url")
            .set(auth(actors.CUSTOMER))
            .expect(403);
          const download = await request(app)
            .get(path + "/download-url")
            .set(auth(actors.ADMIN))
            .expect(200);
          expect(Buffer.from(await (await fetch(download.body.data.url)).arrayBuffer())).toEqual(file);
        } finally {
          await storage.send(
            new DeleteObjectCommand({ Bucket: env.objectStorageBucket, Key: document.objectKey })
          );
          storage.destroy();
          await prisma.customerDocument.delete({ where: { id: document.id } });
        }
      }
    );
  });

  describe("vehicle performance", () => {
    const url = "/api/admin/reports/vehicles";
    const query = { period: "day", date: "2033-02-01" };
    it("protects both formats and validates calendar dates", async () => {
      expect((await request(app).get(url).query(query)).status).toBe(401);
      for (const format of ["json", "csv"])
        expect(
          (
            await request(app)
              .get(url)
              .query({ ...query, format })
              .set(auth(actors.CUSTOMER))
          ).status
        ).toBe(403);
      expect(
        (
          await request(app)
            .get(url)
            .query({ ...query, date: "2033-02-29" })
            .set(auth(actors.ADMIN))
        ).status
      ).toBe(422);
    });
    it("matches Vietnam midnight, excludes incomplete trips and aggregates independent ledgers once", async () => {
      const start = new Date("2033-02-01T00:00:00+07:00");
      const vehicle = await prisma.vehicle.findUniqueOrThrow({ where: { id: platformVehicleId } });
      const rental = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: vehicle.id,
        status: "COMPLETED"
      });
      await prisma.rentalBooking.update({
        where: { id: rental.id },
        data: {
          completedAt: start,
          platformNetRevenue: 100000,
          promoPlatformCost: 10000,
          depositHeldAmount: 500000
        }
      });
      for (const status of ["COMPLETED", "CONFIRMED"] as const) {
        const other = await createRentalFixture({
          customerId: actors.CUSTOMER.id,
          vehicleId: vehicle.id,
          status
        });
        await prisma.rentalBooking.update({
          where: { id: other.id },
          data: { completedAt: status === "COMPLETED" ? new Date(start.getTime() + 86400000) : start }
        });
      }
      const wallet = await prisma.customerWallet.findUniqueOrThrow({ where: { userId: actors.CUSTOMER.id } });
      await prisma.customerWalletTransaction.createMany({
        data: [1000, 2000].map((amount) => ({
          walletId: wallet.id,
          rentalId: rental.id,
          type: "REFUND" as const,
          amount,
          createdAt: start
        }))
      });
      for (const entry of [
        { vehicleId: vehicle.id, amount: 5000 },
        { rentalId: rental.id, amount: 3000 },
        { vehicleId: partnerVehicleId, rentalId: rental.id, amount: 4000 },
        { amount: 7000 },
        { vehicleId: vehicle.id, amount: 10000, category: "PROMO_SUBSIDY" as const }
      ]) {
        const e = await prisma.operatingExpense.create({
          data: { category: "OTHER", incurredAt: start, description: runId, ...entry }
        });
        tracked.expenseIds.push(e.id);
      }
      const filtered = { ...query, search: vehicle.plateNumber, ownership: "PLATFORM" };
      const result = await request(app).get(url).query(filtered).set(auth(actors.ADMIN));
      expect(result.status, JSON.stringify(result.body)).toBe(200);
      expect(result.body.data).toMatchObject({
        total: 1,
        unassigned: null,
        summary: {
          trips: 1,
          gmv: 1000000,
          revenue: 100000,
          subsidy: 10000,
          expenses: 8000,
          refunds: 3000,
          profit: 79000,
          margin: 79
        }
      });
      const all = await request(app).get(url).query(query).set(auth(actors.ADMIN));
      expect(all.body.data.unassigned.expenses).toBe(7000);
      expect(all.body.data.summary.expenses).toBe(12000);
      const csv = await request(app)
        .get(url)
        .query({ ...filtered, format: "csv" })
        .set(auth(actors.ADMIN));
      expect(csv.text).toContain(",1,1000000,100000,10000,3000,8000,79000,79");
      expect(csv.text.trim().split("\r\n")).toHaveLength(2);
      expect(
        await prisma.auditLog.count({
          where: { actorId: actors.ADMIN.id, action: "VEHICLE_PERFORMANCE_EXPORTED" }
        })
      ).toBe(1);
    });
  });

  describe("rental exception operations", () => {
    let sequence = 300;
    async function fixture() {
      const original = await prisma.vehicle.findUniqueOrThrow({ where: { id: platformVehicleId } });
      const target = await prisma.vehicle.create({
        data: {
          ...original,
          features: undefined,
          id: randomUUID(),
          plateNumber: `OP-${randomUUID().slice(0, 8)}`
        }
      });
      tracked.vehicleIds.push(target.id);
      const rental = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: platformVehicleId,
        rentalMode: "WITH_DRIVER",
        status: "CONFIRMED",
        paymentMethod: "CASH"
      });
      const pickupAt = new Date(Date.now() + sequence++ * 86400000);
      const saved = await prisma.rentalBooking.update({
        where: { id: rental.id },
        data: { pickupAt, returnAt: new Date(pickupAt.getTime() + 14400000) }
      });
      return { rental: saved, target };
    }
    const propose = (id: string, vehicleId: string) =>
      request(app)
        .post(`/api/admin/rentals/${id}/replacement`)
        .set(auth(actors.ADMIN))
        .send({ vehicleId, reason: "Xe ban đầu cần sửa chữa" });
    const respond = (id: string, operationId: string, accept = true, actor = actors.CUSTOMER) =>
      request(app)
        .post(`/api/rentals/${id}/operations/${operationId}/respond`)
        .set(auth(actor))
        .send({ accept });
    const noShow = (id: string, actor = actors.ADMIN) =>
      request(app)
        .post(`/api/admin/rentals/${id}/no-show`)
        .set(auth(actor))
        .send({ reason: "Đã liên hệ xác minh khách không đến", contactConfirmed: true });

    for (const action of ["accept", "heading"]) {
      it("does not reopen cancelled bookings during driver " + action, async () => {
        const rental = await createRentalFixture({
          customerId: actors.CUSTOMER.id,
          driverId: driverProfileId,
          vehicleId: platformVehicleId,
          status: "CONFIRMED",
          rentalMode: "WITH_DRIVER",
          paymentMethod: "CASH"
        });
        const advance = () =>
          request(app).post(`/api/drivers/rentals/${rental.id}/${action}`).set(auth(actors.DRIVER)).send({});
        const [cancel, driver] = await Promise.all([
          request(app)
            .post(`/api/rentals/${rental.id}/cancel`)
            .set(auth(actors.CUSTOMER))
            .send({ reason: "Hủy trước giờ khởi hành", expectedFee: 0 }),
          advance()
        ]);
        expect(cancel.status).toBe(200);
        expect([200, 409]).toContain(driver.status);
        expect((await advance()).status).toBe(409);
        expect((await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } })).status).toBe(
          "CANCELLED_BY_CUSTOMER"
        );
      });
    }

    it("requires renewed consent when the cancellation fee changes and prevents duplicate cancellation", async () => {
      const { rental } = await fixture();
      const cancel = (expectedFee: number) =>
        request(app)
          .post(`/api/rentals/${rental.id}/cancel`)
          .set(auth(actors.CUSTOMER))
          .send({ reason: "Thay đổi lịch trình", expectedFee });
      for (const [hours, fee] of [
        [50, 0],
        [36, 30000],
        [12, 100000]
      ]) {
        await prisma.rentalBooking.update({
          where: { id: rental.id },
          data: { bookingDepositAmount: 100000, pickupAt: new Date(Date.now() + hours * 3600000) }
        });
        const detail = await request(app).get(`/api/rentals/${rental.id}`).set(auth(actors.CUSTOMER));
        expect(detail.body.data.cancellationFeePreview).toBe(fee);
      }
      expect((await cancel(30000)).body.error.code).toBe("CANCELLATION_FEE_CHANGED");
      expect((await cancel(100000)).status).toBe(200);
      expect((await cancel(100000)).status).toBe(409);
      const saved = await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } });
      expect(Number(saved.cancellationFee)).toBe(100000);
    });

    it("cancels verified no-show once, releases wallet hold once, and rejects premature/unauthorized requests", async () => {
      const { rental } = await fixture();
      expect((await noShow(rental.id, actors.CUSTOMER)).status).toBe(403);
      expect((await noShow(rental.id)).status).toBe(409);
      const amount = 150000;
      await prisma.$transaction(async (tx) => {
        await tx.rentalBooking.update({
          where: { id: rental.id },
          data: {
            pickupAt: new Date(Date.now() - 7200000),
            returnAt: new Date(Date.now() + 3600000),
            paymentMethod: "WALLET"
          }
        });
        await holdCustomerWallet(tx, {
          userId: actors.CUSTOMER.id,
          rentalId: rental.id,
          amount,
          description: "No-show test hold"
        });
        await tx.payment.create({
          data: {
            rentalId: rental.id,
            customerId: actors.CUSTOMER.id,
            amount,
            authorizedAmount: amount,
            method: "WALLET",
            status: "AUTHORIZED"
          }
        });
      });
      const before = await prisma.customerWallet.findUniqueOrThrow({ where: { userId: actors.CUSTOMER.id } });
      const results = await Promise.all([noShow(rental.id), noShow(rental.id)]);
      expect(results.map((r) => r.status)).toEqual([200, 200]);
      expect(results[0].body.data.id).toBe(results[1].body.data.id);
      const after = await prisma.customerWallet.findUniqueOrThrow({ where: { id: before.id } });
      expect(Number(after.availableBalance) - Number(before.availableBalance)).toBe(amount);
      expect(Number(before.heldBalance) - Number(after.heldBalance)).toBe(amount);
      expect(
        await prisma.customerWalletTransaction.count({ where: { rentalId: rental.id, type: "RELEASE" } })
      ).toBe(1);
      expect(
        await prisma.rentalStatusLog.count({
          where: { rentalId: rental.id, toStatus: "CANCELLED_BY_SYSTEM" }
        })
      ).toBe(1);
      expect(
        Number((await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } })).finalTotal)
      ).toBe(0);
    });

    it("creates one refund request for a paid no-show even when cancellation is repeated", async () => {
      const { rental } = await fixture();
      const refundCustomer = await createUser("CUSTOMER", 95, await bcrypt.hash(password, 10), true);
      await prisma.rentalBooking.update({
        where: { id: rental.id },
        data: {
          customerId: refundCustomer.id,
          pickupAt: new Date(Date.now() - 7200000),
          returnAt: new Date(Date.now() + 3600000)
        }
      });
      await prisma.payment.create({
        data: {
          rentalId: rental.id,
          customerId: refundCustomer.id,
          amount: 100000,
          capturedAmount: 100000,
          method: "VIETQR",
          status: "PAID",
          paidAt: new Date()
        }
      });
      const results = await Promise.all([noShow(rental.id), noShow(rental.id)]);
      expect(results.map((r) => r.status)).toEqual([200, 200]);
      const refunds = await prisma.refundRequest.findMany({ where: { rentalId: rental.id } });
      expect(refunds).toHaveLength(1);
      expect(Number(refunds[0].amount)).toBe(100000);
      expect(
        await prisma.notification.count({
          where: { userId: refundCustomer.id, title: { contains: rental.bookingCode } }
        })
      ).toBe(1);
    });

    it("closes a no-show alert after handover without reporting a successful cancellation", async () => {
      const { rental } = await fixture();
      const saved = await prisma.rentalBooking.update({
        where: { id: rental.id },
        data: { pickupAt: new Date(Date.now() - 7200000), returnAt: new Date(Date.now() + 3600000) }
      });
      await processOperationDeadlines();
      const alert = await prisma.rentalOperation.findUniqueOrThrow({
        where: { dedupeKey: rental.id + ":NO_SHOW" }
      });
      expect(alert.status).toBe("PENDING");
      expect((await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } })).updatedAt).toEqual(
        saved.updatedAt
      );
      await submitCheckIn(rental.id, actors.ADMIN.id, "STAFF", {
        odometerKm: 100,
        fuelLevelPct: 100,
        photos: await photos(rental.id, "ADMIN"),
        pin: rentalStartPin(rental.id)
      });
      await processOperationDeadlines();
      expect((await prisma.rentalOperation.findUniqueOrThrow({ where: { id: alert.id } })).status).toBe(
        "RESOLVED"
      );
      expect((await noShow(rental.id)).status).toBe(409);
    });

    it("serializes no-show against immediate handover without resurrecting a cancelled rental", async () => {
      const { rental } = await fixture();
      await prisma.rentalBooking.update({
        where: { id: rental.id },
        data: { pickupAt: new Date(Date.now() - 7200000), returnAt: new Date(Date.now() + 3600000) }
      });
      const preparedPhotos = await photos(rental.id, "ADMIN");
      const outcomes = await Promise.allSettled([
        noShow(rental.id).then((r) => {
          if (r.status !== 200) throw new Error(String(r.status));
          return r;
        }),
        submitCheckIn(rental.id, actors.ADMIN.id, "STAFF", {
          odometerKm: 100,
          fuelLevelPct: 100,
          photos: preparedPhotos,
          pin: rentalStartPin(rental.id)
        })
      ]);
      expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(1);
      const saved = await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } });
      expect(["IN_RENTAL", "CANCELLED_BY_SYSTEM"]).toContain(saved.status);
      expect(
        await prisma.rentalStatusLog.count({
          where: { rentalId: rental.id, toStatus: { in: ["IN_RENTAL", "CANCELLED_BY_SYSTEM"] } }
        })
      ).toBe(1);
    });

    it("requires customer consent, preserves immutable contract/prices and applies replacement only once", async () => {
      const { rental, target } = await fixture();
      const contract = await request(app)
        .post(`/api/rentals/${rental.id}/contract`)
        .set(auth(actors.CUSTOMER))
        .send({});
      expect(contract.status).toBe(200);
      const proposals = await Promise.all([propose(rental.id, target.id), propose(rental.id, target.id)]);
      expect(proposals.map((r) => r.status)).toEqual([200, 200]);
      const operation = proposals[0].body.data;
      expect(operation.id).toBe(proposals[1].body.data.id);
      expect((await respond(rental.id, operation.id, true, secondCustomer)).status).toBe(403);
      expect((await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } })).vehicleId).toBe(
        platformVehicleId
      );
      const accepted = await Promise.all([
        respond(rental.id, operation.id),
        respond(rental.id, operation.id)
      ]);
      expect(accepted.map((r) => r.status)).toEqual([200, 200]);
      const saved = await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } });
      expect(saved.vehicleId).toBe(target.id);
      expect(saved.estimatedRentalTotal.toString()).toBe(rental.estimatedRentalTotal.toString());
      expect(saved.pricingSnapshot).toEqual(rental.pricingSnapshot);
      expect(saved.ownerId).toBe(rental.ownerId);
      expect(await prisma.payment.count({ where: { rentalId: rental.id } })).toBe(0);
      expect(
        (await prisma.rentalContract.findUniqueOrThrow({ where: { rentalId: rental.id } })).contentHash
      ).toBe(contract.body.data.contentHash);
      expect(
        await prisma.auditLog.count({ where: { entityId: rental.id, action: "RENTAL_REPLACEMENT_APPROVED" } })
      ).toBe(1);
      const pack = await request(app).get(`/api/rentals/${rental.id}/documents`).set(auth(actors.CUSTOMER));
      expect(JSON.stringify(pack.body)).toContain(target.plateNumber);
      expect((await respond(rental.id, operation.id, false)).status).toBe(409);
    });

    it("5.5 swaps mid-trip with evidence, guards maintenance, bills independent meters and releases one deposit", async () => {
      const { rental, target } = await fixture();
      const rentalId = rental.id,
        customerId = rental.customerId;
      const start = new Date(Date.now() - 3600000),
        end = new Date(Date.now() + 3600000);
      await submitCheckIn(rentalId, actors.ADMIN.id, "STAFF", {
        odometerKm: 9000,
        fuelLevelPct: 90,
        photos: await photos(rentalId, "ADMIN")
      });
      await prisma.rentalBooking.update({
        where: { id: rentalId },
        data: {
          status: "IN_RENTAL",
          pickupAt: start,
          actualStartAt: start,
          returnAt: end,
          pricingSnapshot: { dailyKmLimit: 50, overageFeePerKm: 2000 },
          paymentMethod: "WALLET",
          depositHeldAmount: 500000
        }
      });
      await prisma.payment.create({
        data: {
          rentalId,
          customerId,
          method: "WALLET",
          status: "AUTHORIZED",
          amount: 1500000,
          authorizedAmount: 1500000,
          depositHoldAmount: 500000,
          rentalComponentAmount: 1000000
        }
      });
      await prisma.customerWallet.update({
        where: { userId: customerId },
        data: { heldBalance: { increment: 1500000 } }
      });
      const path = "/api/admin/rentals/" + rentalId;
      const outgoing = {
        km: 9040,
        fuel: 85,
        photo: await sendEvidence(actors.ADMIN, path + "/photos/SWAP_OUT")
      };
      const incoming = {
        km: 120,
        fuel: 40,
        photo: await sendEvidence(actors.ADMIN, path + "/photos/SWAP_IN")
      };
      const swap = (km = 9040, photo = outgoing.photo) =>
        request(app)
          .post(path + "/replacement")
          .set(auth(actors.ADMIN))
          .send({
            reason: "Đổi xe vì sự cố giữa chuyến",
            vehicleId: target.id,
            handover: { location: "Bãi xe trung tâm", outgoing: { ...outgoing, km, photo }, incoming }
          });
      expect((await propose(rentalId, target.id)).status).toBe(409);
      expect((await swap(8999)).status).toBe(422);
      expect((await swap(9040, incoming.photo)).status).toBe(422);
      const refused = await swap();
      expect(refused.status, JSON.stringify(refused.body)).toBe(200);
      expect((await respond(rentalId, refused.body.data.id, false)).status).toBe(200);
      expect(await prisma.rentalLeg.count({ where: { rentalId } })).toBe(0);
      const oldProof = await photos(rentalId, "ADMIN", "CHECK_OUT");
      const op = (await swap()).body.data;
      expect((await swap(9041)).status).toBe(409);
      await processOperationDeadlines();
      const block = await prisma.vehicleAvailabilityBlock.create({
        data: { vehicleId: target.id, startAt: start, endAt: end, reason: "MAINTENANCE" }
      });
      expect((await respond(rentalId, op.id)).body.error.code).toBe("VEHICLE_BLOCKED");
      expect(await prisma.rentalLeg.count({ where: { rentalId } })).toBe(0);
      await prisma.vehicleAvailabilityBlock.delete({ where: { id: block.id } });
      const accepted = await Promise.all([respond(rentalId, op.id), respond(rentalId, op.id)]);
      expect(accepted.map((r) => r.status)).toEqual([200, 200]);
      const legs = await prisma.rentalLeg.findMany({ where: { rentalId }, orderBy: { sequence: "asc" } });
      expect(legs.map((l) => l.vehicleId)).toEqual([platformVehicleId, target.id]);
      expect(legs[0].endAt).toEqual(legs[1].startAt);
      expect(
        (
          await request(app)
            .get("/api/rentals/" + rentalId + "/photos/" + op.id + "-incoming")
            .set(auth(actors.CUSTOMER))
        ).body.data.url
      ).toBeTruthy();
      const calendar = await request(app)
        .get("/api/admin/operations/calendar")
        .query({ startAt: start.toISOString(), endAt: end.toISOString(), vehicleId: platformVehicleId })
        .set(auth(actors.ADMIN));
      expect(calendar.body.data.events.find((e: { recordId: string }) => e.recordId === rentalId).endAt).toBe(
        legs[1].startAt.toISOString()
      );
      const proof = await photos(rentalId, "ADMIN", "CHECK_OUT");
      const finish = (odometerKm: number, legSequence: number | undefined = 2, files = proof) =>
        request(app)
          .post(path + "/check-out")
          .set(auth(actors.ADMIN))
          .send({ odometerKm, fuelLevelPct: 40, photos: files, legSequence });
      expect((await finish(9050, 1, oldProof)).body.error.code).toBe("LEG_CHANGED");
      expect((await finish(9050, 2, oldProof)).body.error.code).toBe("EVIDENCE_INVALID");
      expect((await finish(119)).status).toBe(422);
      const out = await finish(140);
      expect(out.status, JSON.stringify(out.body)).toBe(200);
      expect(out.body.data.extraCharges).toHaveLength(2);
      const charges = await prisma.rentalExtraCharge.findMany({ where: { rentalId } });
      expect(Number(charges.find((c) => c.category === "OVERAGE_KM")?.amount)).toBe(20000);
      const fuel = charges.find((c) => c.category === "FUEL_SHORTAGE")!;
      expect(fuel.legSequence).toBe(1);
      const confirm = () =>
        request(app)
          .post("/api/rentals/" + rentalId + "/confirm-return")
          .set(auth(actors.CUSTOMER));
      const paid = await confirm();
      expect(paid.status, JSON.stringify(paid.body)).toBe(200);
      expect((await confirm()).status).toBe(409);
      const bill = await prisma.rentalLeg.findMany({ where: { rentalId }, orderBy: { sequence: "asc" } });
      expect(bill.map((l) => Number(l.extraAmount))).toEqual([Number(fuel.amount), 20000]);
      expect(bill.reduce((a, l) => a + Number(l.rentalAmount), 0)).toBe(1000000);
      expect(Number(paid.body.data.depositRefundedAmount)).toBe(480000 - Number(fuel.amount));
      expect(await prisma.customerWalletTransaction.count({ where: { rentalId, type: "RELEASE" } })).toBe(1);
      expect(await prisma.payment.count({ where: { rentalId } })).toBe(1);
      const invoice = await prisma.invoice.findUniqueOrThrow({ where: { rentalId } });
      expect((invoice.fareBreakdown as { legs: unknown[] }).legs).toHaveLength(2);
      expect(Number(invoice.total)).toBe(1020000 + Number(fuel.amount));
      const report = await request(app)
        .get("/api/admin/reports/vehicles")
        .query({
          period: "day",
          date: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
          search: target.plateNumber
        })
        .set(auth(actors.ADMIN));
      expect(report.body.data.summary.gmv).toBe(Number(bill[1].rentalAmount) + 20000);
      const docs = await request(app)
        .get("/api/rentals/" + rentalId + "/documents")
        .set(auth(actors.CUSTOMER));
      expect(JSON.stringify(docs.body)).toContain("Chặng 2");
    });
    it("rechecks replacement maintenance conflicts at acceptance and allows retry after removal", async () => {
      const { rental, target } = await fixture();
      const proposal = await propose(rental.id, target.id);
      expect(proposal.status).toBe(200);
      const block = await prisma.vehicleAvailabilityBlock.create({
        data: {
          vehicleId: target.id,
          startAt: rental.pickupAt,
          endAt: rental.returnAt,
          reason: "MAINTENANCE"
        }
      });
      expect((await respond(rental.id, proposal.body.data.id)).status).toBe(409);
      expect((await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } })).vehicleId).toBe(
        platformVehicleId
      );
      expect(
        (await prisma.rentalOperation.findUniqueOrThrow({ where: { id: proposal.body.data.id } })).status
      ).toBe("PENDING");
      await prisma.vehicleAvailabilityBlock.delete({ where: { id: block.id } });
      expect((await respond(rental.id, proposal.body.data.id)).status).toBe(200);
    });

    it("keeps the original vehicle when declined/expired and rejects incompatible or already-inspected changes", async () => {
      const { rental, target } = await fixture();
      expect((await propose(rental.id, partnerVehicleId)).status).toBe(409);
      const proposal = await propose(rental.id, target.id);
      expect((await respond(rental.id, proposal.body.data.id, false)).status).toBe(200);
      const again = await propose(rental.id, target.id);
      await prisma.rentalOperation.update({
        where: { id: again.body.data.id },
        data: { deadlineAt: new Date(Date.now() - 1000) }
      });
      expect((await respond(rental.id, again.body.data.id)).status).toBe(409);
      await processOperationDeadlines();
      expect(
        (await prisma.rentalOperation.findUniqueOrThrow({ where: { id: again.body.data.id } })).status
      ).toBe("EXPIRED");
      expect((await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } })).vehicleId).toBe(
        platformVehicleId
      );
      await submitCheckIn(rental.id, actors.ADMIN.id, "STAFF", {
        odometerKm: 100,
        fuelLevelPct: 100,
        photos: await photos(rental.id, "ADMIN")
      });
      expect((await propose(rental.id, target.id)).status).toBe(409);
    });

    it("escalates overdue owner/return responses once without charging or assuming acceptance", async () => {
      for (const status of ["PENDING_CONFIRMATION", "READY_FOR_HANDOVER", "RETURN_INSPECTION"] as const) {
        const { rental } = await fixture();
        await prisma.rentalBooking.update({ where: { id: rental.id }, data: { status } });
        await prisma.rentalStatusLog.create({
          data: {
            rentalId: rental.id,
            fromStatus: "CONFIRMED",
            toStatus: status,
            createdAt: new Date(Date.now() - 25 * 3600000)
          }
        });
        await Promise.all([processOperationDeadlines(), processOperationDeadlines()]);
        const items = await prisma.rentalOperation.findMany({
          where: { rentalId: rental.id, kind: "RESPONSE_TIMEOUT" }
        });
        expect(items).toHaveLength(1);
        expect(items[0].status).toBe("PENDING");
        expect((await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } })).status).toBe(
          status
        );
        expect(await prisma.payment.count({ where: { rentalId: rental.id } })).toBe(0);
        expect(
          (await request(app).get("/api/admin/operations/queue").set(auth(actors.CUSTOMER))).status
        ).toBe(403);
        expect((await request(app).get("/api/admin/operations/queue").set(auth(actors.ADMIN))).status).toBe(
          200
        );
        expect(
          (
            await request(app)
              .post(`/api/admin/rentals/${rental.id}/operations/${items[0].id}/resolve`)
              .set(auth(actors.ADMIN))
              .send({ reason: "Đã liên hệ, đang xử lý theo quy trình" })
          ).status
        ).toBe(200);
        await processOperationDeadlines();
        expect(
          await prisma.rentalOperation.count({ where: { rentalId: rental.id, status: "PENDING" } })
        ).toBe(0);
      }
    });
  });

  describe("additional exception concurrency", () => {
    it("admits only one of two simultaneous replacements onto the same vehicle", async () => {
      const original = await prisma.vehicle.findUniqueOrThrow({ where: { id: platformVehicleId } });
      const target = await prisma.vehicle.create({
        data: {
          ...original,
          features: undefined,
          id: randomUUID(),
          plateNumber: `RACE-${randomUUID().slice(0, 8)}`
        }
      });
      tracked.vehicleIds.push(target.id);
      const rentals = [];
      const start = new Date(Date.now() + 320 * 86400000);
      for (let i = 0; i < 2; i++) {
        const rental = await createRentalFixture({
          customerId: actors.CUSTOMER.id,
          vehicleId: platformVehicleId,
          status: "CONFIRMED",
          rentalMode: "WITH_DRIVER"
        });
        await prisma.rentalBooking.update({
          where: { id: rental.id },
          data: { pickupAt: start, returnAt: new Date(start.getTime() + 3600000) }
        });
        const proposal = await request(app)
          .post(`/api/admin/rentals/${rental.id}/replacement`)
          .set(auth(actors.ADMIN))
          .send({ vehicleId: target.id, reason: "Xe cần thay thế để bảo dưỡng" });
        expect(proposal.status).toBe(200);
        rentals.push({ id: rental.id, operationId: proposal.body.data.id });
      }
      const results = await Promise.all(
        rentals.map((r) =>
          request(app)
            .post(`/api/rentals/${r.id}/operations/${r.operationId}/respond`)
            .set(auth(actors.CUSTOMER))
            .send({ accept: true })
        )
      );
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(
        await prisma.rentalBooking.count({
          where: { id: { in: rentals.map((r) => r.id) }, vehicleId: target.id }
        })
      ).toBe(1);
    });

    it("escalates pending extensions without approving/charging and closes the alert after rejection", async () => {
      const rental = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: partnerVehicleId,
        ownerId: ownerProfileId,
        status: "CONFIRMED",
        rentalMode: "WITH_DRIVER",
        paymentMethod: "CASH"
      });
      const start = new Date(Date.now() + 330 * 86400000);
      const end = new Date(start.getTime() + 3600000);
      await prisma.rentalBooking.update({
        where: { id: rental.id },
        data: { status: "IN_RENTAL", pickupAt: start, returnAt: end }
      });
      const extension = await requestExtension(rental.id, actors.CUSTOMER.id, {
        newReturnAt: new Date(end.getTime() + 3600000)
      });
      await prisma.rentalExtension.update({
        where: { id: extension.id },
        data: { createdAt: new Date(Date.now() - 7200000) }
      });
      await processOperationDeadlines();
      await processOperationDeadlines();
      const alerts = await prisma.rentalOperation.findMany({
        where: { rentalId: rental.id, kind: "RESPONSE_TIMEOUT" }
      });
      expect(alerts).toHaveLength(1);
      expect((await prisma.rentalExtension.findUniqueOrThrow({ where: { id: extension.id } })).status).toBe(
        "PENDING"
      );
      expect((await prisma.rentalBooking.findUniqueOrThrow({ where: { id: rental.id } })).returnAt).toEqual(
        end
      );
      expect(await prisma.payment.count({ where: { rentalId: rental.id } })).toBe(0);
      await reviewExtension(actors.OWNER.id, extension.id, {
        approve: false,
        note: "Không thể đáp ứng lịch mới"
      });
      await processOperationDeadlines();
      expect((await prisma.rentalOperation.findUniqueOrThrow({ where: { id: alerts[0].id } })).status).toBe(
        "RESOLVED"
      );
    });
  });

  describe("central operations schedule", () => {
    const slot = (days: number) => new Date(Date.now() + days * 86400000);
    const range = (startAt: Date, hours = 4) => ({
      startAt: startAt.toISOString(),
      endAt: new Date(startAt.getTime() + hours * 3600000).toISOString()
    });
    async function scheduleRental(vehicleId: string, startAt: Date, hours = 4, driverId?: string) {
      const rental = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId,
        ownerId: vehicleId === partnerVehicleId ? ownerProfileId : undefined,
        status: "CONFIRMED",
        driverId
      });
      return prisma.rentalBooking.update({
        where: { id: rental.id },
        data: { pickupAt: startAt, returnAt: new Date(startAt.getTime() + hours * 3600000) }
      });
    }

    it("serializes owner/admin maintenance, rejects overlap on edit, audits removal and releases the slot", async () => {
      const times = range(slot(200));
      const body = { vehicleId: partnerVehicleId, ...times, reason: "MAINTENANCE", note: runId };
      const results = await Promise.all([
        request(app).post("/api/admin/operations/maintenance").set(auth(actors.ADMIN)).send(body),
        request(app)
          .post(`/api/owners/me/vehicles/${partnerVehicleId}/blocks`)
          .set(auth(actors.OWNER))
          .send(body)
      ]);
      expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
      const block = results.find((result) => result.status === 201)!.body.data;
      expect(
        await prisma.vehicleAvailabilityBlock.count({
          where: { vehicleId: partnerVehicleId, startAt: new Date(times.startAt) }
        })
      ).toBe(1);
      const patch = {
        ...times,
        endAt: new Date(new Date(times.endAt).getTime() + 3600000).toISOString(),
        reason: "REPAIR",
        note: "Updated maintenance"
      };
      expect(
        (
          await request(app)
            .patch(`/api/admin/operations/maintenance/${block.id}`)
            .set(auth(actors.ADMIN))
            .send(patch)
        ).status
      ).toBe(200);
      const adjacent = await request(app)
        .post("/api/admin/operations/maintenance")
        .set(auth(actors.ADMIN))
        .send({
          ...body,
          startAt: patch.endAt,
          endAt: new Date(new Date(patch.endAt).getTime() + 3600000).toISOString()
        });
      expect(adjacent.status, JSON.stringify(adjacent.body)).toBe(201);
      const badEdit = await request(app)
        .patch(`/api/admin/operations/maintenance/${block.id}`)
        .set(auth(actors.ADMIN))
        .send({ ...patch, endAt: adjacent.body.data.endAt });
      expect(badEdit.status).toBe(409);
      expect(
        (
          await prisma.vehicleAvailabilityBlock.findUniqueOrThrow({ where: { id: block.id } })
        ).endAt.toISOString()
      ).toBe(patch.endAt);
      expect(
        (
          await request(app)
            .delete(`/api/admin/operations/maintenance/${block.id}`)
            .set(auth(actors.CUSTOMER))
        ).status
      ).toBe(403);
      expect(
        (await request(app).delete(`/api/admin/operations/maintenance/${block.id}`).set(auth(actors.ADMIN)))
          .status
      ).toBe(200);
      const check = await request(app)
        .post("/api/admin/operations/check")
        .set(auth(actors.ADMIN))
        .send({ vehicleId: partnerVehicleId, ...times, kind: "BLOCK" });
      expect(check.body.data.available).toBe(true);
      expect(
        await prisma.auditLog.count({ where: { entityType: "VEHICLE_BLOCK", entityId: block.id } })
      ).toBe(3);
    });

    it("shows vehicle/driver conflicts, excludes expired holds and enforces schedule permissions", async () => {
      const start = slot(210);
      const first = await scheduleRental(partnerVehicleId, start, 4, driverProfileId);
      const second = await scheduleRental(
        partnerVehicleId,
        new Date(start.getTime() + 3600000),
        4,
        driverProfileId
      );
      const expired = await scheduleRental(partnerVehicleId, start, 4);
      await prisma.rentalBooking.update({
        where: { id: expired.id },
        data: { status: "PENDING_PAYMENT", paymentExpiresAt: new Date(Date.now() - 1000) }
      });
      const params = new URLSearchParams({ ...range(start, 24), vehicleId: partnerVehicleId });
      expect((await request(app).get(`/api/admin/operations/calendar?${params}`)).status).toBe(401);
      expect(
        (await request(app).get(`/api/admin/operations/calendar?${params}`).set(auth(actors.OWNER))).status
      ).toBe(403);
      const result = await request(app)
        .get(`/api/admin/operations/calendar?${params}`)
        .set(auth(actors.ADMIN));
      expect(result.status, JSON.stringify(result.body)).toBe(200);
      expect(result.body.data.events.map((event: { recordId: string }) => event.recordId)).toEqual([
        first.id,
        second.id
      ]);
      expect(result.body.data.conflicts.total).toBe(2);
      const all = await request(app)
        .get(`/api/admin/operations/calendar?${params}&includeInactive=true`)
        .set(auth(actors.ADMIN));
      expect(
        all.body.data.events.find((event: { recordId: string }) => event.recordId === expired.id).locking
      ).toBe(false);
      expect(all.body.data.conflicts.total).toBe(2);
      const driverCheck = await request(app)
        .post("/api/admin/operations/check")
        .set(auth(actors.ADMIN))
        .send({ ...range(start), driverId: driverProfileId });
      expect(driverCheck.body.data.driverRentals).toHaveLength(2);
      const buffer = (await prisma.vehicle.findUniqueOrThrow({ where: { id: partnerVehicleId } }))
        .bufferMinutes;
      const exact = new Date(second.returnAt.getTime() + buffer * 60000);
      const allowed = await request(app)
        .post("/api/admin/operations/check")
        .set(auth(actors.ADMIN))
        .send({ ...range(exact), vehicleId: partnerVehicleId, kind: "BLOCK" });
      expect(allowed.body.data.available).toBe(true);
      const tooClose = await request(app)
        .post("/api/admin/operations/maintenance")
        .set(auth(actors.ADMIN))
        .send({ ...range(new Date(exact.getTime() - 1)), vehicleId: partnerVehicleId });
      expect(tooClose.status).toBe(409);
      const invalid = await request(app)
        .get("/api/admin/operations/calendar?startAt=invalid&endAt=invalid")
        .set(auth(actors.ADMIN));
      expect(invalid.status).toBe(422);
    });

    it("allows only one winner when a new booking races with maintenance", async () => {
      const start = slot(220);
      const times = range(start);
      const results = await Promise.all([
        request(app)
          .post("/api/admin/operations/maintenance")
          .set(auth(actors.ADMIN))
          .send({ vehicleId: partnerVehicleId, ...times }),
        request(app).post("/api/rentals").set(auth(actors.CUSTOMER)).send({
          vehicleId: partnerVehicleId,
          pickupAt: times.startAt,
          returnAt: times.endAt,
          rentalMode: "SELF_DRIVE",
          pickupMethod: "SELF_PICKUP",
          paymentMethod: "CASH"
        })
      ]);
      if (results[1].status === 201) tracked.rentalIds.push(results[1].body.data.id);
      expect(
        results.map((result) => result.status).sort(),
        JSON.stringify(results.map((result) => result.body))
      ).toEqual([201, 409]);
    });

    it("assigns a driver to only one of two overlapping rentals and permits touching driver shifts", async () => {
      const start = slot(230);
      const first = await scheduleRental(partnerVehicleId, start);
      const second = await scheduleRental(platformVehicleId, start);
      const results = await Promise.all(
        [first, second].map((rental) =>
          request(app)
            .post(`/api/admin/rentals/${rental.id}/assign-driver`)
            .set(auth(actors.ADMIN))
            .send({ driverId: driverProfileId })
        )
      );
      expect(
        results.map((result) => result.status).sort(),
        JSON.stringify(results.map((result) => result.body))
      ).toEqual([200, 409]);
      expect(
        await prisma.rentalBooking.count({
          where: { id: { in: [first.id, second.id] }, driverId: driverProfileId }
        })
      ).toBe(1);
      const next = await scheduleRental(platformVehicleId, first.returnAt);
      const assignment = await request(app)
        .post(`/api/admin/rentals/${next.id}/assign-driver`)
        .set(auth(actors.ADMIN))
        .send({ driverId: driverProfileId });
      expect(assignment.status, JSON.stringify(assignment.body)).toBe(200);
    });

    it("rechecks changed rental times after waiting for the rental lock during driver assignment", async () => {
      const start = slot(240);
      const target = await scheduleRental(partnerVehicleId, start, 2);
      await scheduleRental(platformVehicleId, new Date(start.getTime() + 3 * 3600000), 2, driverProfileId);
      let unlock!: () => void;
      let locked!: () => void;
      const lockReady = new Promise<void>((resolve) => {
        locked = resolve;
      });
      const release = new Promise<void>((resolve) => {
        unlock = resolve;
      });
      const transaction = prisma.$transaction(async (tx) => {
        await tx.rentalBooking.update({
          where: { id: target.id },
          data: { returnAt: new Date(start.getTime() + 4 * 3600000) }
        });
        locked();
        await release;
      });
      await lockReady;
      const assigning = request(app)
        .post(`/api/admin/rentals/${target.id}/assign-driver`)
        .set(auth(actors.ADMIN))
        .send({ driverId: driverProfileId })
        .then((result) => result);
      try {
        await new Promise((resolve) => setTimeout(resolve, 100));
      } finally {
        unlock();
      }
      await transaction;
      const result = await assigning;
      expect(result.status, JSON.stringify(result.body)).toBe(409);
      expect(result.body.error.code).toBe("DRIVER_SCHEDULE_CONFLICT");
      expect(
        (await prisma.rentalBooking.findUniqueOrThrow({ where: { id: target.id } })).driverId
      ).toBeNull();
    });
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

    it("issues and acknowledges one immutable contract under concurrent requests without financial changes", async () => {
      const rental = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: partnerVehicleId,
        ownerId: ownerProfileId,
        driverId: driverProfileId,
        status: "CONFIRMED"
      });
      const path = `/api/rentals/${rental.id}`;
      const walletBefore = await prisma.customerWallet.findUniqueOrThrow({
        where: { userId: actors.CUSTOMER.id }
      });
      const empty = await request(app)
        .get(path + "/documents")
        .set(auth(actors.CUSTOMER));
      expect(empty.status).toBe(200);
      expect(empty.body.data.contract).toBeNull();
      expect(await prisma.rentalContract.count({ where: { rentalId: rental.id } })).toBe(0);
      const issued = await Promise.all(
        [actors.CUSTOMER, actors.OWNER, actors.ADMIN].map((actor) =>
          request(app)
            .post(path + "/contract")
            .set(auth(actor))
            .send({})
        )
      );
      for (const result of issued) expect(result.status, JSON.stringify(result.body)).toBe(200);
      const contract = issued[0].body.data;
      expect(new Set(issued.map((result) => result.body.data.id)).size).toBe(1);
      expect(await prisma.rentalContract.count({ where: { rentalId: rental.id } })).toBe(1);
      await prisma.rentalBooking.update({
        where: { id: rental.id },
        data: { pickupAddress: "Changed after issue", estimatedRentalTotal: 2000000 }
      });
      const pack = await request(app)
        .get(path + "/documents")
        .set(auth(actors.OWNER));
      expect(pack.body.data.contract.snapshot).toEqual(contract.snapshot);
      expect(pack.body.data.contract.contentHash).toBe(contract.contentHash);
      expect(JSON.stringify(pack.body.data.contract.snapshot)).not.toContain("Changed after issue");
      expect(
        (
          await request(app)
            .post(path + "/contract/acknowledge")
            .set(auth(actors.CUSTOMER))
            .send({ contentHash: "0".repeat(64), acknowledged: true })
        ).status
      ).toBe(409);
      const confirmations = await Promise.all(
        [1, 2].map(() =>
          request(app)
            .post(path + "/contract/acknowledge")
            .set(auth(actors.CUSTOMER))
            .send({ contentHash: contract.contentHash, acknowledged: true })
        )
      );
      for (const result of confirmations) expect(result.status, JSON.stringify(result.body)).toBe(200);
      expect(confirmations[0].body.data.acknowledgedAt).toBe(confirmations[1].body.data.acknowledgedAt);
      expect(confirmations[0].body.data.acknowledgedById).toBe(actors.CUSTOMER.id);
      expect(confirmations[0].body.data.snapshot).toEqual(contract.snapshot);
      expect(await prisma.payment.count({ where: { rentalId: rental.id } })).toBe(0);
      expect(await prisma.customerWallet.findUnique({ where: { userId: actors.CUSTOMER.id } })).toEqual(
        walletBefore
      );
      await prisma.rentalBooking.update({ where: { id: rental.id }, data: { status: "COMPLETED" } });
    });

    it("5.7 chờ thanh toán, chỉ lập khi đã xác nhận và không phát hành hai lần", async () => {
      const rental = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: platformVehicleId,
        status: "PENDING_PAYMENT"
      });
      const rentalId = rental.id;
      expect(await prisma.rentalContract.count({ where: { rentalId } })).toBe(0);
      await prisma.$transaction(async (tx) => {
        await activateRentalAfterPaymentTx(tx, rentalId);
        await activateRentalAfterPaymentTx(tx, rentalId);
      });
      expect(await prisma.rentalContract.count({ where: { rentalId } })).toBe(1);
      await processRentalPdfs(rentalId);
      const previous = await prisma.rentalPdf.findFirstOrThrow({ where: { rentalId, kind: "contract" } });
      expect(previous.content).toBeTruthy();
      const contract = await prisma.rentalContract.findUniqueOrThrow({ where: { rentalId } });
      const path = "/api/rentals/" + rentalId;
      const ack = await request(app)
        .post(path + "/contract/acknowledge")
        .set(auth(actors.CUSTOMER))
        .send({ contentHash: contract.contentHash, acknowledged: true });
      expect(ack.status).toBe(200);
      const pending = await prisma.rentalPdf.findFirstOrThrow({ where: { rentalId, kind: "contract" } });
      expect(pending.content).toBeNull();
      expect(pending.revision).not.toBe(previous.revision);
      await processRentalPdfs(rentalId);
      const ready = await prisma.rentalPdf.findFirstOrThrow({ where: { rentalId, kind: "contract" } });
      expect(ready.sourceHash).not.toBe(previous.sourceHash);
      expect(ready.content).toBeTruthy();
      const retry = await request(app)
        .post(path + "/contract/acknowledge")
        .set(auth(actors.CUSTOMER))
        .send({ contentHash: contract.contentHash, acknowledged: true });
      expect(retry.status).toBe(200);
      expect(await prisma.rentalPdf.count({ where: { rentalId, dueAt: null } })).toBe(2);
      await prisma.rentalBooking.update({ where: { id: rentalId }, data: { status: "CANCELLED_BY_SYSTEM" } });
    });
    it("enforces document permissions, explicit consent and cancelled/pending status rules", async () => {
      const rental = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: partnerVehicleId,
        ownerId: ownerProfileId,
        driverId: driverProfileId,
        status: "CONFIRMED"
      });
      const path = `/api/rentals/${rental.id}`;
      for (const suffix of [
        "/documents",
        "/documents/export?format=html",
        "/documents/export?format=json",
        "/documents/export?format=pdf"
      ]) {
        expect((await request(app).get(path + suffix)).status).toBe(401);
        expect(
          (
            await request(app)
              .get(path + suffix)
              .set(auth(secondCustomer))
          ).status
        ).toBe(403);
        expect(
          (
            await request(app)
              .get(path + suffix)
              .set(auth(actors.DRIVER))
          ).status
        ).toBe(200);
      }
      expect(
        (
          await request(app)
            .post(path + "/contract")
            .set(auth(secondCustomer))
        ).status
      ).toBe(403);
      expect(
        (
          await request(app)
            .post(path + "/contract")
            .set(auth(actors.DRIVER))
        ).status
      ).toBe(403);
      await prisma.rentalBooking.update({ where: { id: rental.id }, data: { status: "PENDING_PAYMENT" } });
      expect(
        (
          await request(app)
            .post(path + "/contract")
            .set(auth(actors.CUSTOMER))
        ).status
      ).toBe(409);
      await prisma.rentalBooking.update({ where: { id: rental.id }, data: { status: "CONFIRMED" } });
      const result = await request(app)
        .post(path + "/contract")
        .set(auth(actors.OWNER));
      const body = { contentHash: result.body.data.contentHash, acknowledged: true };
      for (const actor of [actors.OWNER, actors.DRIVER, actors.ADMIN, secondCustomer])
        expect(
          (
            await request(app)
              .post(path + "/contract/acknowledge")
              .set(auth(actor))
              .send(body)
          ).status
        ).toBe(403);
      expect(
        (
          await request(app)
            .post(path + "/contract/acknowledge")
            .set(auth(actors.CUSTOMER))
            .send({ ...body, acknowledged: false })
        ).status
      ).toBe(422);
      await prisma.rentalBooking.update({
        where: { id: rental.id },
        data: { status: "CANCELLED_BY_CUSTOMER" }
      });
      expect(
        (
          await request(app)
            .post(path + "/contract/acknowledge")
            .set(auth(actors.CUSTOMER))
            .send(body)
        ).status
      ).toBe(409);
      const archive = await request(app)
        .get(path + "/documents")
        .set(auth(actors.CUSTOMER));
      expect(archive.body.data.contract.id).toBe(result.body.data.id);
      expect(archive.body.data.canAcknowledge).toBe(false);
      expect(
        (
          await request(app)
            .get(path + "/documents/export?format=pdf&type=unknown")
            .set(auth(actors.CUSTOMER))
        ).status
      ).toBe(422);
    });

    it("exports real inspection, approved extension and payment records without inventing tax invoices", async () => {
      const rental = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: partnerVehicleId,
        ownerId: ownerProfileId,
        status: "COMPLETED"
      });
      const path = `/api/rentals/${rental.id}`;
      await prisma.rentalInspection.create({
        data: {
          rentalId: rental.id,
          inspectorId: actors.OWNER.id,
          type: "CHECK_IN",
          odometerKm: 12345,
          fuelLevelPct: 75,
          conditionNotes: '<script>alert("test")</script>',
          photos: { create: { angle: "FRONT", fileUrl: "https://example.test/inspection.jpg" } }
        }
      });
      const approved = await prisma.rentalExtension.create({
        data: {
          rentalId: rental.id,
          requestedById: actors.CUSTOMER.id,
          previousReturnAt: rental.returnAt,
          newReturnAt: new Date(rental.returnAt.getTime() + 3600000),
          additionalBaseFee: 100000,
          vatAmount: 10000,
          totalAmount: 110000,
          status: "APPROVED"
        }
      });
      const pending = await prisma.rentalExtension.create({
        data: {
          rentalId: rental.id,
          requestedById: actors.CUSTOMER.id,
          previousReturnAt: rental.returnAt,
          newReturnAt: new Date(rental.returnAt.getTime() + 7200000),
          additionalBaseFee: 200000,
          totalAmount: 220000,
          status: "PENDING"
        }
      });
      await prisma.payment.create({
        data: {
          rentalId: rental.id,
          customerId: actors.CUSTOMER.id,
          amount: 1000000,
          method: "VIETQR",
          status: "PENDING",
          providerTransactionId: "private-provider-value"
        }
      });
      await prisma.payment.create({
        data: {
          rentalId: rental.id,
          customerId: actors.CUSTOMER.id,
          amount: 500000,
          capturedAmount: 500000,
          refundedAmount: 100000,
          method: "CASH",
          status: "PAID",
          paidAt: new Date()
        }
      });
      await request(app)
        .post(path + "/contract")
        .set(auth(actors.CUSTOMER));
      const exported = await request(app)
        .get(path + "/documents/export?format=html")
        .set(auth(actors.CUSTOMER));
      expect(exported.status, exported.text).toBe(200);
      expect(exported.headers["content-disposition"]).toContain("attachment;");
      expect(exported.headers["cache-control"]).toContain("no-store");
      expect(exported.text).toContain("12345 km");
      expect(exported.text).toContain(approved.id);
      expect(exported.text).not.toContain(pending.id);
      expect(exported.text).toContain("PENDING");
      expect(exported.text).toContain("100.000 VND");
      expect(exported.text).not.toContain("private-provider-value");
      expect(exported.text).not.toContain("<script>");
      expect(exported.text).toContain("&lt;script&gt;");
      expect(exported.text).toContain("Chưa phát hành chứng từ quyết toán");
      const json = await request(app)
        .get(path + "/documents/export?format=json")
        .set(auth(actors.CUSTOMER));
      expect(json.body.contract.contentHash).toHaveLength(64);
      expect(json.body.sections.length).toBeGreaterThan(6);
      const invoice = await prisma.invoice.create({
        data: {
          rentalId: rental.id,
          customerId: actors.CUSTOMER.id,
          invoiceNumber: "DOC-" + randomUUID(),
          subtotalBeforeTax: 1000000,
          vatAmount: 100000,
          total: 1100000,
          depositHeld: 500000,
          depositDeducted: 100000,
          depositRefunded: 400000
        }
      });
      const settled = await request(app)
        .get(path + "/documents")
        .set(auth(actors.CUSTOMER));
      expect(JSON.stringify(settled.body.data.sections)).toContain(invoice.invoiceNumber);
      expect(JSON.stringify(settled.body.data.sections)).toContain("1.100.000 VND");
      expect(settled.body.data.contract.contentHash).toBe(json.body.contract.contentHash);
      await prisma.rentalBooking.update({
        where: { id: rental.id },
        data: {
          rentalMode: "DRIVER_ONLY",
          vehicleId: null,
          customerVehicleInfo: { modelName: "Xe riêng", licensePlate: "TEST-001" }
        }
      });
      const oldContract = await request(app)
        .post(path + "/contract")
        .set(auth(actors.CUSTOMER));
      expect(oldContract.body.data.contentHash).toBe(json.body.contract.contentHash);
      await prisma.rentalContract.update({
        where: { rentalId: rental.id },
        data: { snapshot: { sections: [] } }
      });
      const tampered = await request(app)
        .get(path + "/documents/export?format=pdf&type=contract")
        .set(auth(actors.CUSTOMER));
      expect(tampered.status).toBe(409);
      expect(tampered.body.error.code).toBe("CONTRACT_VERSION_MISMATCH");
    });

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
      await prisma.rentalBooking.update({
        where: { id: rows[0].id },
        data: { createdAt: new Date("2019-01-01"), status: "DISPUTED" }
      });
      for (const role of ["CUSTOMER", "OWNER", "DRIVER"] as const) {
        const active = await request(app)
          .get(`/api/rentals?as=${role.toLowerCase()}`)
          .set(auth(actors[role]));
        expect(active.body.data.filter((r: { id: string }) => r.id === rows[0].id)).toHaveLength(1);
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
      const inspection = { odometerKm: 1000, fuelLevelPct: 100, photos: await photos(rental.id, "OWNER") };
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

  describe("separate rental ratings", () => {
    const rate = (id: string, data: object, actor = actors.CUSTOMER) =>
      request(app)
        .post("/api/rentals/" + id + "/rating")
        .set(auth(actor))
        .send(data);
    const create = () =>
      createRentalFixture({
        customerId: actors.CUSTOMER.id,
        vehicleId: partnerVehicleId,
        ownerId: ownerProfileId,
        driverId: driverProfileId,
        rentalMode: "WITH_DRIVER",
        status: "COMPLETED"
      });
    it("guards ownership, completion and one review per trip, including concurrent duplicates", async () => {
      const trip = await create();
      const payload = {
        vehicleScore: 5,
        ownerScore: 1,
        driverScore: 2,
        comment: "Xe sạch",
        ownerComment: "Giao muộn",
        driverComment: "Lái nhanh"
      };
      expect((await rate(trip.id, payload, secondCustomer)).status).toBe(404);
      expect((await rate(trip.id, { vehicleScore: 5 })).status).toBe(422);
      await prisma.rentalBooking.update({ where: { id: trip.id }, data: { status: "IN_RENTAL" } });
      expect((await rate(trip.id, payload)).status).toBe(409);
      await prisma.rentalBooking.update({ where: { id: trip.id }, data: { status: "COMPLETED" } });
      const responses = await Promise.all([rate(trip.id, payload), rate(trip.id, payload)]);
      expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
      const tickets = await prisma.supportTicket.findMany({ where: { rentalId: trip.id } });
      expect(tickets).toHaveLength(1);
      const ticket = tickets[0];
      expect(ticket).toMatchObject({ priority: "HIGH", status: "OPEN", customerId: actors.CUSTOMER.id });
      expect(ticket.description).toContain("Chủ xe 1/5 · Giao muộn");
      const list = await request(app)
        .get("/api/admin/support/tickets?source=rating&limit=100")
        .set(auth(actors.ADMIN));
      expect(list.body.data.items.every((t: { ticketNo: string }) => t.ticketNo.startsWith("DG-"))).toBe(
        true
      );
      expect(list.body.data.items.some((t: { id: string }) => t.id === ticket.id)).toBe(true);
      const patch = (data: object) =>
        request(app)
          .patch("/api/admin/support/tickets/" + ticket.id)
          .set(auth(actors.ADMIN))
          .send(data);
      expect((await patch({ status: "IN_PROGRESS" })).body.data.assignedToId).toBe(actors.ADMIN.id);
      expect((await patch({ status: "RESOLVED" })).status).toBe(422);
      expect((await patch({ status: "RESOLVED", resolution: "Đã liên hệ và xác minh." })).status).toBe(200);
      const detail = await request(app)
        .get("/api/rentals/" + trip.id)
        .set(auth(actors.CUSTOMER));
      expect(detail.body.data.rating.feedback.resolution).toBe("Đã liên hệ và xác minh.");
      for (const role of ["OWNER", "DRIVER"] as const) {
        const history = await request(app)
          .get("/api/rentals/history?as=" + role.toLowerCase() + "&limit=100")
          .set(auth(actors[role]));
        const review = history.body.data.items.find((r: { id: string }) => r.id === trip.id).rating;
        expect(review[role === "OWNER" ? "ownerComment" : "driverComment"]).toBe(
          role === "OWNER" ? "Giao muộn" : "Lái nhanh"
        );
        expect(review[role === "OWNER" ? "driverComment" : "ownerComment"]).toBeUndefined();
      }
      const publicView = await request(app).get("/api/vehicles/" + partnerVehicleId);
      expect(publicView.body.data.ratings[0].comment).toBe("Xe sạch");
      expect(JSON.stringify(publicView.body)).not.toContain("Lái nhanh");
    });
    it("averages simultaneous reviews independently without losing counts", async () => {
      const [first, second] = await Promise.all([create(), create()]);
      const results = await Promise.all([
        rate(first.id, { vehicleScore: 4, ownerScore: 5, driverScore: 4 }),
        rate(second.id, { vehicleScore: 3, ownerScore: 5, driverScore: 5 })
      ]);
      expect(results.map((r) => r.status)).toEqual([201, 201]);
      expect(results[0].body.data.feedback).toBeNull();
      expect((await prisma.supportTicket.findFirstOrThrow({ where: { rentalId: second.id } })).priority).toBe(
        "MEDIUM"
      );
      const [vehicle, owner, driver] = await Promise.all([
        prisma.vehicle.findUniqueOrThrow({ where: { id: partnerVehicleId } }),
        prisma.ownerProfile.findUniqueOrThrow({ where: { id: ownerProfileId } }),
        prisma.driverProfile.findUniqueOrThrow({ where: { id: driverProfileId } })
      ]);
      const rows = await prisma.rating.findMany({ where: { vehicleId: partnerVehicleId } });
      for (const [record, field] of [
        [vehicle, "vehicleScore"],
        [owner, "ownerScore"],
        [driver, "driverScore"]
      ] as const) {
        expect(record.ratingCount).toBe(rows.length);
        expect(Number(record.ratingAvg)).toBeCloseTo(
          rows.reduce((sum, r) => sum + Number(r[field]), 0) / rows.length,
          2
        );
      }
    });
    it("accepts driver-only trips without inventing vehicle or owner scores", async () => {
      const trip = await create();
      await prisma.rentalBooking.update({
        where: { id: trip.id },
        data: { vehicleId: null, ownerId: null, rentalMode: "DRIVER_ONLY" }
      });
      expect((await rate(trip.id, { driverScore: 5, vehicleScore: 5 })).status).toBe(422);
      const result = await rate(trip.id, { driverScore: 5 });
      expect(result.status).toBe(201);
      expect(result.body.data).toMatchObject({ vehicleScore: null, ownerScore: null, driverScore: 5 });
    });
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
    expect(await prisma.rentalContract.count({ where: { rentalId } })).toBe(0);
    expect(
      (
        await request(app)
          .get("/api/rentals/" + rentalId + "/documents/export?format=pdf&type=contract")
          .set(auth(actors.CUSTOMER))
      ).status
    ).toBe(409);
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
    const issued = await prisma.rentalContract.findUniqueOrThrow({ where: { rentalId } });
    expect(issued.issuedById).toBeNull();
    expect(issued.acknowledgedAt).toBeNull();
    expect(await prisma.rentalPdf.count({ where: { rentalId, dueAt: { not: null } } })).toBe(2);

    const handoverPhotos = await photos(rentalId, "OWNER");
    const attempt = (photos: unknown[]) =>
      request(app)
        .post("/api/owners/rentals/" + rentalId + "/check-in")
        .set(auth(actors.OWNER))
        .send({ odometerKm: 12_000, fuelLevelPct: 100, photos });
    expect([400, 422]).toContain((await attempt([])).status);
    expect((await attempt([{ ...handoverPhotos[0], key: handoverPhotos[0].key + "x" }])).status).toBe(422);
    // Wrong PIN rejected
    const wrongPin = await request(app)
      .post(`/api/owners/rentals/${rentalId}/check-in`)
      .set(auth(actors.OWNER))
      .send({
        odometerKm: 12_000,
        fuelLevelPct: 100,
        pin: startPin === "0000" ? "0001" : "0000",
        photos: handoverPhotos
      });
    expect(wrongPin.status).toBe(422);
    expect(wrongPin.body.error.code).toBe("RENTAL_PIN_INVALID");

    // Owner submits check-in without PIN -> Customer confirms with PIN
    const checkIn = await request(app)
      .post(`/api/owners/rentals/${rentalId}/check-in`)
      .set(auth(actors.OWNER))
      .send({ odometerKm: 12_000, fuelLevelPct: 100, conditionNotes: "Sach se", photos: handoverPhotos });
    expect(checkIn.status).toBe(200);
    expect(checkIn.body.data.status).toBe("READY_FOR_HANDOVER");

    expect((await attempt(handoverPhotos)).status).toBe(409);
    const photoPath = "/api/rentals/" + rentalId + "/photos/" + checkIn.body.data.inspections[0].photos[0].id;
    expect((await request(app).get(photoPath).set(auth(secondCustomer))).status).toBe(403);
    if (process.env.TEST_LOCAL_INTEGRATIONS === "1")
      expect((await request(app).get(photoPath).set(auth(actors.CUSTOMER))).status).toBe(200);
    const confirm = (pin?: string) =>
      request(app)
        .post("/api/rentals/" + rentalId + "/confirm-checkin")
        .set(auth(actors.CUSTOMER))
        .send({ pin });
    expect([400, 422]).toContain((await confirm()).status);
    expect((await confirm(startPin === "1111" ? "2222" : "1111")).status).toBe(422);
    const results = await Promise.all([confirm(startPin), confirm(startPin)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const handOver = results.find((r) => r.status === 200)!;
    expect(handOver.status, JSON.stringify(handOver.body)).toBe(200);
    expect(handOver.body.data.status).toBe("IN_RENTAL");

    const invalidReturn = (photos: unknown[]) =>
      request(app)
        .post("/api/owners/rentals/" + rentalId + "/check-out")
        .set(auth(actors.OWNER))
        .send({ odometerKm: 12180, fuelLevelPct: 95, photos });
    expect([400, 422]).toContain((await invalidReturn([])).status);
    expect((await invalidReturn(handoverPhotos)).status).toBe(422);
    // Owner checks out with taxable cleaning fee + passthrough traffic toll
    const checkOut = await request(app)
      .post(`/api/owners/rentals/${rentalId}/check-out`)
      .set(auth(actors.OWNER))
      .send({
        photos: await photos(rentalId, "OWNER", "CHECK_OUT"),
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

    const path = "/api/rentals/" + rentalId + "/dispute";
    const decide = (version: number) =>
      request(app)
        .post("/api/admin/rentals/" + rentalId + "/resolve-dispute")
        .set(auth(actors.ADMIN))
        .send({
          version,
          responsibility: "SHARED",
          note: "Giảm phí vệ sinh xuống 100.000 đồng",
          resolutions: [{ chargeId, status: "RESOLVED", adjustedAmount: 100000 }]
        });
    expect((await decide(0)).status).toBe(409);
    for (const chargeIds of [
      [chargeId, chargeId],
      [chargeId, randomUUID()]
    ]) {
      expect(
        (
          await request(app)
            .post(path)
            .set(auth(actors.CUSTOMER))
            .send({ reason: "Sai khoản phí", chargeIds })
        ).status
      ).toBe(409);
    }
    const disputed = await request(app)
      .post(`/api/rentals/${rentalId}/dispute`)
      .set(auth(actors.CUSTOMER))
      .send({ reason: "Phi ve sinh cao", chargeIds: [chargeId] });
    expect(disputed.status).toBe(200);
    expect(disputed.body.data.status).toBe("DISPUTED");

    for (const resolutions of [
      [],
      [{ chargeId: randomUUID(), status: "CONFIRMED" }],
      [
        { chargeId, status: "CONFIRMED" },
        { chargeId, status: "WAIVED" }
      ]
    ]) {
      const invalid = await request(app)
        .post(`/api/admin/rentals/${rentalId}/resolve-dispute`)
        .set(auth(actors.ADMIN))
        .send({
          version: 0,
          responsibility: "CUSTOMER",
          note: "Kiểm tra quyết định chưa hợp lệ",
          resolutions
        });
      expect(invalid.status).toBe(409);
      expect(invalid.body.error.code).toBe("DISPUTE_DECISIONS_INVALID");
      expect((await prisma.rentalExtraCharge.findUniqueOrThrow({ where: { id: chargeId } })).status).toBe(
        "DISPUTED"
      );
    }

    expect((await decide(0)).body.error.code).toBe("DISPUTE_RESPONSE_MISSING");
    expect((await request(app).get(path).set(auth(secondCustomer))).status).toBe(403);
    const statement = (actor: Actor, upload: unknown) =>
      request(app)
        .post(path + "/evidence")
        .set(auth(actor))
        .send({ note: "Đối chiếu ảnh trả xe", upload });
    const proof = await sendEvidence(actors.CUSTOMER, path + "/files");
    expect((await statement(actors.OWNER, proof)).status).toBe(422);
    expect((await statement(actors.CUSTOMER, proof)).status).toBe(200);
    expect((await statement(actors.CUSTOMER, proof)).status).toBe(409);
    expect((await statement(actors.OWNER, await sendEvidence(actors.OWNER, path + "/files"))).status).toBe(
      200
    );
    const record = (await request(app).get(path).set(auth(actors.ADMIN))).body.data;
    expect(record.version).toBe(2);
    expect(JSON.stringify(record)).not.toContain(proof.key);
    expect(
      (
        await request(app)
          .get(path + "?fileId=" + record.events[1].id)
          .set(auth(actors.OWNER))
      ).body.data.url
    ).toBeTruthy();
    expect((await decide(1)).body.error.code).toBe("DISPUTE_CHANGED");
    const outcomes = await Promise.all([decide(2), decide(2)]);
    const resolved = outcomes.find((r) => r.status === 200) ?? outcomes[0];
    expect(resolved.status, JSON.stringify(resolved.body)).toBe(200);
    expect(resolved.body.data.status).toBe("COMPLETED");
    expect(outcomes.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await statement(actors.OWNER, undefined)).status).toBe(409);
    expect(
      (
        await prisma.supportTicket.findFirstOrThrow({
          where: { rentalId, ticketNo: { startsWith: "TK-DSP-" } }
        })
      ).status
    ).toBe("RESOLVED");
    expect(
      (await prisma.rentalInspection.findFirstOrThrow({ where: { rentalId, type: "CHECK_OUT" } }))
        .customerConfirmedAt
    ).toBeNull();
    const history = (await request(app).get(path).set(auth(actors.CUSTOMER))).body.data;
    expect(history.events).toHaveLength(4);
    expect(history.events[3]).toMatchObject({
      responsibility: "SHARED",
      settlement: { refundable: 4725000 }
    });
    expect(await prisma.customerWalletTransaction.count({ where: { rentalId, type: "RELEASE" } })).toBe(1);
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

  it("5.4 miễn phí và hoàn cọc VietQR vào ví đúng một lần sau khi duyệt", async () => {
    const customerId = actors.CUSTOMER.id;
    const rental = await createRentalFixture({
      customerId,
      vehicleId: platformVehicleId,
      status: "CONFIRMED",
      paymentMethod: "VIETQR"
    });
    const rentalId = rental.id;
    await prisma.rentalBooking.update({
      where: { id: rentalId },
      data: { status: "RETURN_INSPECTION", depositHeldAmount: 200000 }
    });
    const charge = await prisma.rentalExtraCharge.create({
      data: {
        rentalId,
        category: "CLEANING_FEE",
        description: "Vệ sinh",
        unitPrice: 80000,
        amount: 80000,
        vatAmount: 7273
      }
    });
    const path = "/api/rentals/" + rentalId + "/dispute";
    expect(
      (
        await request(app)
          .post(path)
          .set(auth(actors.CUSTOMER))
          .send({ reason: "Không đồng ý. ".repeat(30) })
      ).status
    ).toBe(200);
    const decide = () =>
      request(app)
        .post("/api/admin/rentals/" + rentalId + "/resolve-dispute")
        .set(auth(actors.ADMIN))
        .send({
          version: 0,
          note: "Ảnh cho thấy xe sạch. ".repeat(15),
          responsibility: "NONE",
          resolutions: [{ chargeId: charge.id, status: "WAIVED" }]
        });
    expect((await decide()).body.error.code).toBe("DISPUTE_PAYMENT_MISMATCH");
    expect((await prisma.rentalExtraCharge.findUniqueOrThrow({ where: { id: charge.id } })).status).toBe(
      "DISPUTED"
    );
    await prisma.payment.create({
      data: {
        rentalId,
        customerId,
        amount: 1200000,
        capturedAmount: 1200000,
        depositHoldAmount: 200000,
        method: "VIETQR",
        status: "PAID",
        paidAt: new Date()
      }
    });
    expect(
      (
        await request(app)
          .post("/api/payments/rentals/" + rentalId + "/refunds")
          .set(auth(actors.CUSTOMER))
          .send({ amount: 200000, reason: "Yêu cầu trước quyết toán" })
      ).status
    ).toBe(409);
    expect((await decide()).status).toBe(200);
    expect((await decide()).status).toBe(409);
    const fee = await prisma.rentalExtraCharge.findUniqueOrThrow({ where: { id: charge.id } });
    expect([Number(fee.amount), Number(fee.vatAmount)]).toEqual([0, 0]);
    const refunds = await prisma.refundRequest.findMany({ where: { rentalId } });
    expect(refunds).toHaveLength(1);
    expect(Number(refunds[0].amount)).toBe(200000);
    const balance = async () =>
      Number(
        (await prisma.customerWallet.findUniqueOrThrow({ where: { userId: customerId } })).availableBalance
      );
    const before = await balance();
    const approve = () =>
      request(app)
        .post("/api/admin/refunds/" + refunds[0].id + "/approve")
        .set(auth(actors.ADMIN))
        .send({});
    expect((await approve()).status).toBe(200);
    expect((await approve()).status).not.toBe(200);
    expect(await balance()).toBe(before + 200000);
    expect((await request(app).get(path).set(auth(actors.CUSTOMER))).body.data.refunds[0].status).toBe(
      "APPROVED"
    );
  });
  it("5.4 ghi nhận tài xế, trách nhiệm và tiền mặt trước khi chốt bồi thường", async () => {
    const customerId = actors.CUSTOMER.id;
    const rental = await createRentalFixture({
      customerId,
      driverId: driverProfileId,
      vehicleId: platformVehicleId,
      rentalMode: "WITH_DRIVER",
      status: "CONFIRMED",
      paymentMethod: "CASH"
    });
    const rentalId = rental.id;
    await prisma.rentalBooking.update({ where: { id: rentalId }, data: { status: "IN_RENTAL" } });
    const out = await request(app)
      .post("/api/drivers/rentals/" + rentalId + "/check-out")
      .set(auth(actors.DRIVER))
      .send({
        photos: await photos(rentalId, "DRIVER", "CHECK_OUT"),
        odometerKm: 220,
        fuelLevelPct: 100,
        extraCharges: [
          {
            category: "DAMAGE_FEE",
            description: "Vết xước cửa sau",
            unitPrice: 300000,
            beneficiary: "DRIVER"
          }
        ]
      });
    expect(out.status, JSON.stringify(out.body)).toBe(200);
    const fee = out.body.data.extraCharges.find((c: { category: string }) => c.category === "DAMAGE_FEE");
    expect(fee.beneficiary).toBe("PLATFORM");
    const path = "/api/rentals/" + rentalId + "/dispute";
    expect(
      (
        await request(app)
          .post(path)
          .set(auth(actors.CUSTOMER))
          .send({ reason: "Vết xước có từ trước", chargeIds: [fee.id] })
      ).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .post(path + "/evidence")
          .set(auth(actors.OWNER))
          .send({ note: "Người ngoài" })
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(path + "/evidence")
          .set(auth(actors.DRIVER))
          .send({ note: "Ảnh lúc nhận có vết xước" })
      ).status
    ).toBe(200);
    const decide = (cashReceived: boolean) =>
      request(app)
        .post("/api/admin/rentals/" + rentalId + "/resolve-dispute")
        .set(auth(actors.ADMIN))
        .send({
          version: 1,
          cashReceived,
          note: "Tài xế ghi nhận nhầm",
          responsibility: "DRIVER",
          resolutions: [{ chargeId: fee.id, status: "WAIVED" }]
        });
    expect((await decide(false)).body.error.code).toBe("CASH_UNCONFIRMED");
    const settled = await decide(true);
    expect(settled.status, JSON.stringify(settled.body)).toBe(200);
    expect(Number(settled.body.data.depositRefundedAmount)).toBe(0);
    expect(await prisma.refundRequest.count({ where: { rentalId } })).toBe(0);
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
    const contract = await prisma.rentalContract.findUniqueOrThrow({ where: { rentalId } });
    expect(contract.issuedById).toBeNull();
    const pdf = (kind: string, actor = secondCustomer) =>
      request(app)
        .get("/api/rentals/" + rentalId + "/documents/export?format=pdf&type=" + kind)
        .set(auth(actor));
    expect((await pdf("invoice")).status).toBe(409);
    expect((await pdf("handover")).status).toBe(409);
    const early = await pdf("contract");
    expect(early.status).toBe(200);
    expect((await readPdf(early.body)).join(" ")).toContain("Tự động khi xác nhận đơn");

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
      .send({ odometerKm: 5000, fuelLevelPct: 90, pin: startPin, photos: await photos(rentalId, "DRIVER") });
    expect(checkIn.status, JSON.stringify(checkIn.body)).toBe(200);
    expect(checkIn.body.data.status).toBe("IN_RENTAL");

    const checkOut = await request(app)
      .post(`/api/drivers/rentals/${rentalId}/check-out`)
      .set(auth(actors.DRIVER))
      .send({
        photos: await photos(rentalId, "DRIVER", "CHECK_OUT"),
        odometerKm: 5050,
        fuelLevelPct: 88,
        extraCharges: []
      });
    expect(checkOut.status, JSON.stringify(checkOut.body)).toBe(200);
    expect(checkOut.body.data.status).toBe("RETURN_INSPECTION");

    const settled = await request(app)
      .post(`/api/rentals/${rentalId}/confirm-return`)
      .set(auth(secondCustomer));
    expect(settled.status, JSON.stringify(settled.body)).toBe(200);
    expect(settled.body.data.status).toBe("COMPLETED");
    expect(Number(settled.body.data.driverNetAmount)).toBeGreaterThan(0);
    expect(await prisma.rentalPdf.count({ where: { rentalId } })).toBe(5);
    await Promise.all([processRentalPdfs(rentalId), processRentalPdfs(rentalId)]);
    const ready = await prisma.rentalPdf.findMany({ where: { rentalId, dueAt: null } });
    expect(ready).toHaveLength(5);
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { rentalId } });
    const expected = {
      contract: "Hợp đồng thuê xe",
      handover: "5000 km",
      return: "5050 km",
      invoice: invoice.invoiceNumber,
      bundle: "Bộ chứng từ theo đơn"
    };
    for (const row of ready) {
      const response = await pdf(row.kind);
      expect(response.status).toBe(200);
      expect(response.headers["content-type"]).toMatch(/^application\/pdf/);
      expect(response.headers["content-disposition"]).toMatch(/^attachment; filename="GoRent-.+\.pdf"$/);
      expect(response.headers["cache-control"]).toContain("no-store");
      expect(response.body.equals(Buffer.from(row.content!))).toBe(true);
      const text = (await readPdf(response.body)).join(" ");
      expect(text).toContain(expected[row.kind]);
      expect(text).not.toContain("s3://");
      if (row.kind === "invoice") {
        expect(text).toContain("Thuế đã gồm trong tổng (VAT)");
        expect(text).toContain(Number(invoice.total).toLocaleString("vi-VN") + " VND");
        expect(text).not.toContain("Phạt nguội");
      }
      if (row.kind === "bundle") {
        for (const value of ["5000 km", "5050 km", invoice.invoiceNumber, "Bản hợp đồng đã lưu"])
          expect(text).toContain(value);
      }
    }
    expect((await pdf("invoice", actors.CUSTOMER)).status).toBe(403);
    expect((await pdf("return", actors.DRIVER)).status).toBe(200);
    expect((await pdf("invoice", actors.ADMIN)).status).toBe(200);
    expect((await prisma.rentalContract.findUniqueOrThrow({ where: { rentalId } })).contentHash).toBe(
      contract.contentHash
    );
    // A cached bundle must never mask a change in source data.
    await prisma.rentalInspection.update({
      where: { rentalId_type: { rentalId, type: "CHECK_OUT" } },
      data: { conditionNotes: "Đối chiếu vết xước mới" }
    });
    const fresh = await pdf("bundle");
    expect((await readPdf(fresh.body)).join(" ")).toContain("Đối chiếu vết xước mới");
    expect(await prisma.invoice.findUnique({ where: { rentalId } })).toEqual(invoice);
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

  describe("5.6 phạt nguội", () => {
    async function setup() {
      const booking = await createRentalFixture({
        customerId: actors.CUSTOMER.id,
        ownerId: ownerProfileId,
        vehicleId: partnerVehicleId,
        driverId: driverProfileId,
        rentalMode: "WITH_DRIVER",
        status: "COMPLETED"
      });
      const rentalId = booking.id,
        now = Date.now(),
        path = "/api/rentals/" + rentalId + "/fines";
      const original = await prisma.rentalBooking.update({
        where: { id: rentalId },
        data: {
          actualStartAt: new Date(now - 7200000),
          actualReturnAt: new Date(now - 3600000),
          depositHeldAmount: 500000,
          depositRefundedAmount: 500000
        }
      });
      const invoice = await prisma.invoice.create({
        data: {
          rentalId,
          customerId: booking.customerId,
          invoiceNumber: "F-" + randomUUID(),
          subtotalBeforeTax: 1000000,
          total: 1000000,
          depositRefunded: 500000
        }
      });
      const car = await prisma.vehicle.findUniqueOrThrow({ where: { id: partnerVehicleId } });
      const file = (who: Actor, kind: string) => sendEvidence(who, path + "/files/" + kind);
      const notice = {
        noticeNo: "TB-" + randomUUID(),
        issuer: "Đơn vị thử nghiệm",
        plateNumber: car.plateNumber,
        occurredAt: new Date(now - 5400000).toISOString(),
        location: "Điểm A",
        violation: "Lỗi thử nghiệm",
        amount: 800000,
        upload: await file(actors.OWNER, "NOTICE")
      };
      const open = (data: unknown = notice, who = actors.OWNER) =>
        request(app)
          .post(path)
          .set(auth(who))
          .send(data as object);
      const read = (who = actors.CUSTOMER) => request(app).get(path).set(auth(who));
      const respond = (id: string, data: object, who = actors.CUSTOMER) =>
        request(app)
          .post(path + "/" + id + "/respond")
          .set(auth(who))
          .send(data);
      const staff = (id: string, data: object, action = "review", who = actors.ADMIN) =>
        request(app)
          .post("/api/admin/rentals/" + rentalId + "/fines/" + id + "/" + action)
          .set(auth(who))
          .send(data);
      const assign = {
        action: "ASSIGN",
        responsible: "CUSTOMER",
        amount: 800000,
        payee: "AUTHORITY",
        note: "Đã kiểm tra chứng từ gốc và thông tin người lái",
        checked: true,
        version: 1
      };
      return { rentalId, original, invoice, notice, open, read, path, file, staff, respond, assign };
    }
    it("chỉ mở hồ sơ trên đơn đã hoàn tất và chỉ nhận chứng từ đúng đơn", async () => {
      const a = await setup();
      const b = await setup();
      expect((await b.open({ ...b.notice, upload: a.notice.upload })).body.error.code).toBe(
        "EVIDENCE_INVALID"
      );
      await prisma.rentalBooking.update({
        where: { id: b.rentalId },
        data: { status: "CANCELLED_BY_SYSTEM" }
      });
      expect((await b.open()).body.error.code).toBe("FINE_TRIP");
      expect(await prisma.trafficFine.count({ where: { rentalId: b.rentalId } })).toBe(0);
      expect((await a.open()).status).toBe(200);
      const repeat = await a.open({
        ...a.notice,
        noticeNo: a.notice.noticeNo.replaceAll("-", "").toLowerCase(),
        issuer: "Tên viết tắt",
        violation: "Mô tả lại vi phạm",
        upload: await a.file(actors.OWNER, "NOTICE")
      });
      expect(repeat.body.error.code).toBe("FINE_DUPLICATE");
      expect(await prisma.trafficFine.count({ where: { rentalId: a.rentalId } })).toBe(1);
    });
    it("ví thiếu tiền không phát sinh công nợ và vẫn cho phép khiếu nại, đổi bên chịu trách nhiệm", async () => {
      const { rentalId, notice, open, file, staff, respond, assign, read } = await setup();
      const wallet = () => prisma.customerWallet.findUniqueOrThrow({ where: { userId: actors.CUSTOMER.id } });
      const before = await wallet();
      const amount = Math.floor(Number(before.availableBalance)) + 1;
      const id = (await open({ ...notice, amount })).body.data.id;
      expect(
        (
          await staff(id, {
            ...assign,
            amount,
            payee: "PLATFORM",
            upload: await file(actors.ADMIN, "ADVANCE")
          })
        ).status
      ).toBe(200);
      expect((await respond(id, { action: "ACCEPT", amount, version: 2 })).status).toBe(200);
      expect((await respond(id, { action: "PAY_WALLET", amount, version: 3 })).body.error.code).toBe(
        "FINE_BALANCE"
      );
      expect(await wallet()).toEqual(before);
      expect((await read()).body.data.items[0]).toMatchObject({ status: "ACCEPTED", version: 3 });
      expect(
        (await respond(id, { action: "APPEAL", version: 3, note: "Đề nghị kiểm tra tài xế" })).status
      ).toBe(200);
      expect((await respond(id, { action: "PAY_WALLET", amount, version: 4 })).status).toBe(409);
      expect((await staff(id, { ...assign, amount, version: 4, responsible: "DRIVER" })).status).toBe(200);
      expect((await respond(id, { action: "ACCEPT", amount, version: 5 })).status).toBe(403);
      expect((await respond(id, { action: "ACCEPT", amount, version: 5 }, actors.DRIVER)).status).toBe(200);
      expect(await prisma.customerWalletTransaction.count({ where: { rentalId } })).toBe(0);
    });
    it("kiểm tra phạm vi, chống trùng, xác minh phí cũ và đóng hồ sơ sai", async () => {
      const { rentalId, notice, open, read, path, staff, assign } = await setup();
      expect((await read(secondCustomer)).status).toBe(403);
      expect((await open(notice, actors.CUSTOMER)).status).toBe(403);
      expect((await open({ ...notice, plateNumber: "30X99999" })).body.error.code).toBe("FINE_VEHICLE");
      expect((await open({ ...notice, occurredAt: new Date().toISOString() })).body.error.code).toBe(
        "FINE_TIME"
      );
      expect((await open({ ...notice, upload: undefined })).status).toBe(422);
      expect((await open(notice, actors.ADMIN)).body.error.code).toBe("EVIDENCE_INVALID");
      const results = await Promise.all([open(), open()]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const id = results.find((r) => r.status === 200)!.body.data.id;
      expect((await read()).body.data.items).toHaveLength(0);
      const detail = (await read(actors.ADMIN)).body.data;
      expect(JSON.stringify(detail)).not.toContain(notice.upload.key);
      const url = path + "?fileId=" + detail.items[0].events[0].id;
      expect((await request(app).get(url).set(auth(actors.CUSTOMER))).status).toBe(404);
      expect((await request(app).get(url).set(auth(actors.ADMIN))).body.data.url).toBeTruthy();
      expect((await staff(id, assign, "review", actors.OWNER)).status).toBe(403);
      expect((await staff(id, { ...assign, amount: 900000 })).status).toBe(422);
      await prisma.rentalExtraCharge.create({
        data: {
          rentalId,
          category: "TOLL_AND_FINE",
          status: "CONFIRMED",
          description: "Đã thu lúc trả xe",
          unitPrice: 800000,
          amount: 800000
        }
      });
      expect((await staff(id, assign)).body.error.code).toBe("FINE_PRIOR");
      expect(
        (await staff(id, { action: "DISMISS", note: "Khoản này đã thu khi trả xe", version: 1 })).body.data
          .status
      ).toBe("DISMISSED");
      expect(await prisma.customerWalletTransaction.count({ where: { rentalId } })).toBe(0);
      expect((await request(app).get("/api/admin/fines").set(auth(actors.CUSTOMER))).status).toBe(403);
    });
    it("tạm dừng khiếu nại, xét giảm, chuyển ví đúng một lần và giữ nguyên hóa đơn, cọc", async () => {
      const { rentalId, original, invoice, notice, open, read, file, staff, respond, assign } = await setup();
      const id = (await open()).body.data.id;
      const balances = async () => [
        Number(
          (await prisma.customerWallet.findUniqueOrThrow({ where: { userId: actors.CUSTOMER.id } }))
            .availableBalance
        ),
        Number(
          (await prisma.ownerWallet.findUnique({ where: { ownerId: ownerProfileId } }))?.availableBalance ?? 0
        )
      ];
      const before = await balances();
      expect((await staff(id, { ...assign, payee: "OWNER" })).body.error.code).toBe("FINE_ADVANCE");
      expect((await staff(id, assign)).body.data.status).toBe("NOTIFIED");
      expect(
        await prisma.notification.count({
          where: { userId: actors.CUSTOMER.id, title: { contains: original.bookingCode } }
        })
      ).toBe(1);
      expect((await respond(id, { action: "PAY_WALLET", version: 2, amount: 800000 })).status).toBe(409);
      expect(
        (await respond(id, { action: "ACCEPT", version: 2, amount: 800000 }, actors.DRIVER)).status
      ).toBe(403);
      const appeal = {
        action: "APPEAL",
        version: 2,
        note: "Đề nghị kiểm tra lại mức tiền",
        upload: await file(actors.CUSTOMER, "APPEAL")
      };
      expect((await respond(id, appeal)).body.data.status).toBe("APPEALED");
      expect((await respond(id, { action: "ACCEPT", version: 3, amount: 800000 })).status).toBe(409);
      expect(await balances()).toEqual(before);
      expect(
        (
          await staff(id, {
            ...assign,
            version: 3,
            payee: "OWNER",
            upload: await file(actors.ADMIN, "ADVANCE"),
            amount: 600000
          })
        ).status
      ).toBe(200);
      expect((await respond(id, { action: "ACCEPT", version: 4, amount: 800000 })).status).toBe(409);
      expect((await respond(id, { action: "ACCEPT", version: 4, amount: 600000 })).status).toBe(200);
      const pay = () => respond(id, { action: "PAY_WALLET", version: 5, amount: 600000 });
      const outcomes = await Promise.all([pay(), pay()]);
      expect(outcomes.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await balances()).toEqual([before[0] - 600000, before[1] + 600000]);
      expect(await prisma.customerWalletTransaction.count({ where: { rentalId, type: "SETTLEMENT" } })).toBe(
        1
      );
      expect(await prisma.ownerWalletTransaction.count({ where: { rentalId, type: "SETTLEMENT" } })).toBe(1);
      expect(await prisma.rentalBooking.findUnique({ where: { id: rentalId } })).toEqual(original);
      expect(await prisma.invoice.findUnique({ where: { rentalId } })).toEqual(invoice);
      const detail = (await read()).body.data.items[0];
      expect(detail.events.map((e: { action: string }) => e.action)).toEqual([
        "OPEN",
        "ASSIGN",
        "APPEAL",
        "ASSIGN",
        "ACCEPT",
        "PAY_WALLET"
      ]);
      expect(detail.customerLedgerId).toBeTruthy();
      const queue = await request(app)
        .get("/api/admin/fines")
        .query({ search: notice.noticeNo, status: "SETTLED" })
        .set(auth(actors.ADMIN));
      expect(queue.status, JSON.stringify(queue.body)).toBe(200);
      expect(Number(queue.body.data.summary[0]._sum.dueAmount)).toBe(600000);
      expect(
        JSON.stringify(
          (
            await request(app)
              .get("/api/rentals/" + rentalId + "/documents")
              .set(auth(actors.CUSTOMER))
          ).body
        )
      ).toContain(notice.noticeNo);
    });
    it("tài xế nộp ngoài ví, trả lại biên lai sai và chống duyệt lặp", async () => {
      const { rentalId, notice, open, read, path, file, staff, respond, assign } = await setup();
      const id = (await open()).body.data.id;
      expect((await staff(id, { ...assign, responsible: "DRIVER" })).status).toBe(200);
      const driver = (data: object) => respond(id, data, actors.DRIVER);
      expect((await driver({ action: "ACCEPT", version: 2, amount: 800000 })).status).toBe(200);
      const reference = "PAY-" + randomUUID();
      const submit = async (version: number) =>
        driver({
          action: "SUBMIT_RECEIPT",
          reference,
          version,
          amount: 800000,
          upload: await file(actors.DRIVER, "PAYMENT")
        });
      expect((await submit(3)).body.data.status).toBe("PAYMENT_REVIEW");
      const payment = (await read(actors.ADMIN)).body.data.items[0].events.at(-1);
      expect(
        (
          await request(app)
            .get(path + "?fileId=" + payment.id)
            .set(auth(actors.CUSTOMER))
        ).status
      ).toBe(404);
      const confirm = {
        action: "CONFIRM",
        amount: 800000,
        reference,
        version: 4,
        note: "Đã kiểm tra biên lai"
      };
      expect((await staff(id, { ...confirm, reference: "sai" }, "reconcile")).status).toBe(409);
      expect(
        (await staff(id, { ...confirm, action: "REJECT", note: "Ảnh bị mờ, cần gửi lại" }, "reconcile")).body
          .data.status
      ).toBe("ACCEPTED");
      expect((await submit(5)).status).toBe(200);
      const approve = () => staff(id, { ...confirm, version: 6 }, "reconcile");
      expect((await Promise.all([approve(), approve()])).map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await prisma.customerWalletTransaction.count({ where: { rentalId } })).toBe(0);
      const next = await open({
        ...notice,
        noticeNo: randomUUID(),
        violation: "Vi phạm khác",
        upload: await file(actors.OWNER, "NOTICE")
      });
      const other = next.body.data.id;
      await staff(other, assign);
      await respond(other, { action: "ACCEPT", version: 2, amount: 800000 });
      expect(
        (
          await respond(other, {
            action: "SUBMIT_RECEIPT",
            amount: 800000,
            version: 3,
            reference,
            upload: await file(actors.CUSTOMER, "PAYMENT")
          })
        ).status
      ).toBe(409);
    });
  });
  it("accepts form and compressed logins, authorizes rental rooms and revokes the socket on logout", async () => {
    // Use the real HTTP and Socket.IO transports, with no external pub/sub connections.
    const redis = vi.spyOn(redisConfig, "connectRedis").mockResolvedValue(null);
    const http = createServer(app);
    const io = await registerSocketServer(http).finally(() => redis.mockRestore());
    http.listen(0, "127.0.0.1");
    await once(http, "listening");
    const address = http.address();
    if (!address || typeof address === "string") throw new Error("Missing test port");
    const url = "http://127.0.0.1:" + address.port;
    const connect = (token: string) =>
      socketClient(url, {
        transports: ["websocket"],
        auth: { token },
        autoConnect: false,
        forceNew: true,
        reconnection: false,
        timeout: 4000
      });
    const invalid = connect("");
    let customer: ReturnType<typeof connect> | undefined;
    try {
      const loginBody = { phone: actors.CUSTOMER.phone, password, portal: "CUSTOMER" };
      const form = await request(app).post("/api/auth/login").type("form").send(loginBody);
      expect(form.status).toBe(200);
      expect(form.body.data.user.id).toBe(actors.CUSTOMER.id);
      const result = await fetch(url + "/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "content-encoding": "gzip" },
        body: new Uint8Array(gzipSync(JSON.stringify(loginBody)))
      });
      expect(result.status).toBe(200);
      const { data } = (await result.json()) as {
        data: { user: { id: string }; tokens: { accessToken: string } };
      };
      expect(data.user.id).toBe(actors.CUSTOMER.id);
      const token = data.tokens.accessToken;
      const denied = new Promise<Error>((resolve) => invalid.once("connect_error", resolve));
      invalid.connect();
      expect((await denied).message).toBe("AUTH_INVALID_TOKEN");
      customer = connect(token);
      const client = customer;
      const connected = new Promise<void>((resolve, reject) => {
        client.once("connect", resolve);
        client.once("connect_error", reject);
      });
      customer.connect();
      await connected;
      expect(await customer.timeout(4000).emitWithAck("join:rental", otherCustomerRentalId)).toEqual({
        success: false
      });
      // Keep real authentication, but hold its result until the browser leaves the detail view.
      const serverSocket = io.sockets.sockets.get(client.id!)!;
      const left = new Promise<void>((resolve) => serverSocket.once("leave:rental", () => resolve()));
      const authenticate = authService.authenticate;
      const slowAuth = vi.spyOn(authService, "authenticate").mockImplementationOnce(async (value) => {
        const verified = await authenticate(value);
        await left;
        return verified;
      });
      try {
        const joining = client.timeout(4000).emitWithAck("join:rental", refundRentalId);
        client.emit("leave:rental", refundRentalId);
        expect(await joining).toEqual({ success: false });
        expect(serverSocket.rooms.has("rental:" + refundRentalId)).toBe(false);
      } finally {
        slowAuth.mockRestore();
      }
      // If the user reopens the same booking, a late result must not undo the new subscription.
      let release!: () => void;
      const hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      const delayed = vi.spyOn(authService, "authenticate").mockImplementationOnce(async (value) => {
        const verified = await authenticate(value);
        await hold;
        return verified;
      });
      try {
        const oldJoin = client.timeout(8000).emitWithAck("join:rental", refundRentalId);
        client.emit("leave:rental", refundRentalId);
        expect(await client.timeout(4000).emitWithAck("join:rental", refundRentalId)).toEqual({
          success: true
        });
        release();
        expect(await oldJoin).toEqual({ success: false });
        expect(serverSocket.rooms.has("rental:" + refundRentalId)).toBe(true);
      } finally {
        release();
        delayed.mockRestore();
      }
      const updates: string[] = [];
      client.on("rental.documents.updated", ({ rentalId }) => updates.push(rentalId));
      const audience = { id: refundRentalId, customerId: actors.CUSTOMER.id, owner: null, driver: null };
      emitToRental(otherCustomerRentalId, "rental.documents.updated", { rentalId: otherCustomerRentalId });
      emitRentalUpdate(audience, "rental.documents.updated", { rentalId: refundRentalId });
      // Use the next acknowledged join as an ordered barrier instead of sleeping for duplicate events.
      await client.timeout(4000).emitWithAck("join:rental", refundRentalId);
      expect(updates).toEqual([refundRentalId]);
      const unsubscribed = new Promise<void>((resolve) => serverSocket.once("leave:rental", () => resolve()));
      client.emit("leave:rental", refundRentalId);
      await unsubscribed;
      expect(serverSocket.rooms.has("rental:" + refundRentalId)).toBe(false);
      emitToRental(refundRentalId, "rental.documents.updated", { rentalId: refundRentalId });
      emitRentalUpdate(audience, "rental.documents.updated", { rentalId: refundRentalId });
      await client.timeout(4000).emitWithAck("join:rental", refundRentalId);
      expect(updates).toEqual([refundRentalId, refundRentalId]);
      const disconnected = new Promise<string>((resolve) => client.once("disconnect", resolve));
      expect(
        (
          await request(app)
            .post("/api/auth/logout")
            .set("Authorization", "Bearer " + token)
        ).status
      ).toBe(200);
      expect(await disconnected).toBe("io server disconnect");
      expect(
        (
          await request(app)
            .get("/api/rentals/history")
            .set("Authorization", "Bearer " + token)
        ).status
      ).toBe(401);
      expect((await request(app).get("/api/rentals/history").set(auth(actors.CUSTOMER))).status).toBe(200);
    } finally {
      invalid.close();
      customer?.close();
      await io.close();
    }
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
