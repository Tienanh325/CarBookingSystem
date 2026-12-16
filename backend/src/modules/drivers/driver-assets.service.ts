import { randomUUID } from "node:crypto";
import { prisma } from "../../config/prisma";
import {
  isObjectStorageConfigured,
  signedDownloadUrl,
  signedUploadUrl,
  verifyUploadedDocument,
  storageReference
} from "../../integrations/object-storage.service";
import { ApiError } from "../../utils/api-error";
import { createNotification } from "../notifications/notification.service";

async function profile(userId: string) {
  const driver = await prisma.driverProfile.findUnique({ where: { userId } });
  if (!driver) throw new ApiError(404, "DRIVER_NOT_FOUND", "Khong tim thay ho so tai xe");
  return driver;
}

export async function listDocuments(userId: string) {
  const driver = await profile(userId);
  return prisma.driverDocument.findMany({ where: { driverId: driver.id }, orderBy: { createdAt: "desc" } });
}

export async function createDocumentUpload(
  userId: string,
  input: { type: string; fileName: string; mimeType: string; fileSize: number; expiresAt?: string }
) {
  const driver = await profile(userId);
  const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `drivers/${driver.id}/${input.type}/${randomUUID()}-${safeName}`;
  const uploadUrl = await signedUploadUrl(key, input.mimeType, input.fileSize);
  const document = await prisma.driverDocument.create({
    data: {
      driverId: driver.id,
      type: input.type,
      fileUrl: storageReference(key),
      objectKey: isObjectStorageConfigured() ? key : null,
      originalName: input.fileName,
      mimeType: input.mimeType,
      fileSize: input.fileSize,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
      status: "PENDING"
    }
  });
  return { document, uploadUrl, expiresInSeconds: uploadUrl ? 900 : 0 };
}

export async function documentDownload(userId: string, id: string, staff = false) {
  const document = await prisma.driverDocument.findUnique({ where: { id }, include: { driver: true } });
  if (!document || (!staff && document.driver.userId !== userId))
    throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Khong tim thay tai lieu");
  if (!document.objectKey || !isObjectStorageConfigured()) {
    return { url: document.fileUrl, expiresInSeconds: 300 };
  }
  return { url: await signedDownloadUrl(document.objectKey), expiresInSeconds: 300 };
}

export async function listAllAssets(
  kind: "documents" | "vehicles" | "vehicle-documents",
  query: {
    search?: string;
    status?: string;
    ownershipType?: "PLATFORM" | "PARTNER";
    page: number;
    limit: number;
  }
) {
  const skip = (query.page - 1) * query.limit;
  const search = query.search?.trim();
  if (kind === "documents") {
    await prisma.driverDocument.updateMany({
      where: { expiresAt: { lt: new Date() }, status: "APPROVED" },
      data: { status: "EXPIRED" }
    });
    const where = {
      AND: [
        query.status ? { status: query.status as never } : {},
        search
          ? {
              OR: [
                { originalName: { contains: search } },
                { type: { contains: search } },
                {
                  driver: {
                    user: {
                      OR: [{ fullName: { contains: search } }, { phone: { contains: search } }]
                    }
                  }
                }
              ]
            }
          : {}
      ]
    };
    const [items, total] = await Promise.all([
      prisma.driverDocument.findMany({
        where,
        include: { driver: { include: { user: true } } },
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit
      }),
      prisma.driverDocument.count({ where })
    ]);
    return { items, total, page: query.page, limit: query.limit };
  }

  if (kind === "vehicle-documents") {
    await prisma.vehicleDocument.updateMany({
      where: { expiresAt: { lt: new Date() }, status: "APPROVED" },
      data: { status: "EXPIRED" }
    });
    const where = query.status ? { status: query.status as never } : {};
    const [items, total] = await Promise.all([
      prisma.vehicleDocument.findMany({
        where,
        include: { vehicle: { include: { owner: { include: { user: true } } } } },
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit
      }),
      prisma.vehicleDocument.count({ where })
    ]);
    return { items, total, page: query.page, limit: query.limit };
  }

  const where = {
    AND: [
      query.status ? { registrationStatus: query.status as never } : {},
      query.ownershipType ? { ownershipType: query.ownershipType } : {},
      search
        ? {
            OR: [
              { plateNumber: { contains: search } },
              { brand: { contains: search } },
              { model: { contains: search } },
              { pickupAddress: { contains: search } },
              {
                owner: {
                  OR: [
                    { businessName: { contains: search } },
                    {
                      user: {
                        OR: [{ fullName: { contains: search } }, { phone: { contains: search } }]
                      }
                    }
                  ]
                }
              }
            ]
          }
        : {}
    ]
  };
  const [items, total] = await Promise.all([
    prisma.vehicle.findMany({
      where,
      include: {
        owner: { include: { user: true } },
        vehicleType: true,
        images: { orderBy: { sortOrder: "asc" } },
        documents: true
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: query.limit
    }),
    prisma.vehicle.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function reviewDocument(
  id: string,
  actorId: string,
  input: { status: "APPROVED" | "REJECTED"; reason?: string }
) {
  const document = await prisma.driverDocument.findUnique({ where: { id }, include: { driver: true } });
  if (!document) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Khong tim thay tai lieu");
  if (input.status === "APPROVED") await verifyUploadedDocument(document);
  const updated = await prisma.driverDocument.update({
    where: { id },
    data: {
      status: input.status,
      rejectionReason: input.reason,
      reviewedById: actorId,
      reviewedAt: new Date(),
      verifiedAt: input.status === "APPROVED" ? new Date() : null
    }
  });
  await createNotification({
    userId: document.driver.userId,
    title: input.status === "APPROVED" ? "Tài liệu tài xế đã được duyệt" : "Tài liệu tài xế bị từ chối",
    body: input.reason ?? `Tài liệu ${document.type}: ${input.status}`,
    push: true
  });
  return updated;
}

export async function reviewVehicleDocument(
  id: string,
  actorId: string,
  input: { status: "APPROVED" | "REJECTED"; reason?: string }
) {
  const doc = await prisma.vehicleDocument.findUnique({
    where: { id },
    include: { vehicle: { include: { owner: true } } }
  });
  if (!doc) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Khong tim thay giay to xe");
  const updated = await prisma.vehicleDocument.update({
    where: { id },
    data: {
      status: input.status,
      rejectionReason: input.reason,
      reviewedById: actorId,
      reviewedAt: new Date()
    }
  });
  if (doc.vehicle.owner) {
    await createNotification({
      userId: doc.vehicle.owner.userId,
      title: input.status === "APPROVED" ? "Giấy tờ xe đã được duyệt" : "Giấy tờ xe bị từ chối",
      body: `${doc.vehicle.plateNumber} · ${doc.type}`,
      push: true
    });
  }
  return updated;
}

export async function reviewVehicle(id: string, status: "APPROVED" | "REJECTED" | "SUSPENDED") {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    include: { owner: true }
  });
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Khong tim thay phuong tien");
  const updated = await prisma.vehicle.update({
    where: { id },
    data: { registrationStatus: status, ...(status === "REJECTED" ? { isActive: false } : {}) }
  });
  if (vehicle.owner) {
    await createNotification({
      userId: vehicle.owner.userId,
      title:
        status === "APPROVED"
          ? "Phương tiện đã được duyệt"
          : status === "SUSPENDED"
            ? "Phương tiện bị tạm ngưng"
            : "Phương tiện bị từ chối",
      body: vehicle.plateNumber,
      push: true
    });
  }
  return updated;
}
