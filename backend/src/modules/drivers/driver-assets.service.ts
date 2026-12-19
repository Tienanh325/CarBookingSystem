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
  if (!driver) throw new ApiError(404, "DRIVER_NOT_FOUND", "Không tìm thấy hồ sơ tài xế.");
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
    throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Không tìm thấy giấy tờ.");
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
  if (!document) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Không tìm thấy giấy tờ.");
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

export async function vehicleDocumentDownload(id: string) {
  const doc = await prisma.vehicleDocument.findUnique({ where: { id } });
  if (!doc?.objectKey) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Chưa có tệp gốc của giấy tờ này.");
  return { url: await signedDownloadUrl(doc.objectKey) };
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
  if (!doc) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Không tìm thấy giấy tờ xe.");
  if (input.status === "REJECTED" && !input.reason?.trim())
    throw new ApiError(422, "REASON_REQUIRED", "Hãy ghi rõ lý do từ chối giấy tờ.");
  if (input.status === "APPROVED") {
    if (
      !doc.objectKey ||
      !doc.objectKey.startsWith("vehicles/" + doc.vehicleId + "/") ||
      !doc.objectKey.includes("/" + doc.type + "/")
    )
      throw new ApiError(422, "FILE_REQUIRED", "Phải có tệp gốc trước khi duyệt.");
    if (
      (doc.expiresAt && doc.expiresAt <= new Date()) ||
      (doc.type !== "VEHICLE_REGISTRATION" && !doc.expiresAt)
    )
      throw new ApiError(422, "DOCUMENT_EXPIRED", "Giấy tờ hết hạn hoặc thiếu ngày hết hạn.");
    await verifyUploadedDocument(doc);
  }
  const latest = await prisma.vehicleDocument.findFirst({
    where: { vehicleId: doc.vehicleId, type: doc.type },
    orderBy: { createdAt: "desc" }
  });
  if (latest?.id !== id || doc.status !== "PENDING")
    throw new ApiError(409, "DOCUMENT_REVIEWED", "Chỉ xử lý bản mới nhất đang chờ duyệt.");
  const updated = await prisma.vehicleDocument.update({
    where: { id, status: "PENDING" },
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
      body: `${doc.vehicle.plateNumber} · ${input.reason ?? "Đã duyệt giấy tờ"}`,
      push: true
    });
  }
  return updated;
}

export async function reviewVehicle(
  id: string,
  status: "APPROVED" | "REJECTED" | "SUSPENDED",
  actorId: string,
  reason?: string
) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    include: { owner: true, images: true, documents: { orderBy: { createdAt: "desc" } } }
  });
  if (!vehicle) throw new ApiError(404, "VEHICLE_NOT_FOUND", "Không tìm thấy xe.");
  if (status === "APPROVED" && vehicle.ownershipType === "PARTNER") {
    if (!vehicle.images.some((i) => i.objectKey?.includes("/IMAGE/")))
      throw new ApiError(422, "IMAGE_REQUIRED", "Chủ xe cần tải ảnh xe trước khi duyệt.");
    for (const type of ["VEHICLE_REGISTRATION", "INSPECTION", "INSURANCE"]) {
      const doc = vehicle.documents.find((d) => d.type === type);
      if (
        !doc?.objectKey ||
        doc.status !== "APPROVED" ||
        (doc.expiresAt ? doc.expiresAt <= new Date() : type !== "VEHICLE_REGISTRATION")
      )
        throw new ApiError(
          422,
          "DOSSIER_INCOMPLETE",
          "Cần duyệt đủ đăng ký xe, đăng kiểm và bảo hiểm còn hiệu lực."
        );
    }
  }
  const [updated] = await prisma.$transaction([
    prisma.vehicle.update({
      where: { id },
      data: {
        registrationStatus: status,
        ...(status === "REJECTED" ? { isActive: false } : status === "APPROVED" ? { isActive: true } : {})
      }
    }),
    prisma.auditLog.create({
      data: {
        entityId: id,
        entityType: "VEHICLE",
        actorId,
        action: "VEHICLE_REVIEW",
        metadata: { status, reason: reason ?? null }
      }
    })
  ]);
  if (vehicle.owner) {
    await createNotification({
      userId: vehicle.owner.userId,
      title:
        status === "APPROVED"
          ? "Phương tiện đã được duyệt"
          : status === "SUSPENDED"
            ? "Phương tiện bị tạm ngưng"
            : "Phương tiện bị từ chối",
      body: reason ? vehicle.plateNumber + " · " + reason : vehicle.plateNumber,
      push: true
    });
  }
  return updated;
}
