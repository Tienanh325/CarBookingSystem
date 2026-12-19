import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import {
  isObjectStorageConfigured,
  signedDownloadUrl,
  signedUploadUrl,
  verifyUploadedDocument,
  storageReference
} from "../../integrations/object-storage.service";
import { createNotification } from "../notifications/notification.service";

const LICENSE_RANK: Record<string, string[]> = {
  A1: ["A1", "A2", "A"],
  A2: ["A2", "A"],
  A: ["A"],
  B1: ["B1", "B2", "B", "C", "D", "E", "FB2", "FC", "FD", "FE"],
  B2: ["B2", "B", "C", "D", "E", "FB2", "FC", "FD", "FE"],
  B: ["B", "B2", "C", "D", "E"],
  C: ["C", "D", "E", "FC", "FD", "FE"],
  D: ["D", "E", "FD", "FE"],
  E: ["E", "FE"]
};

export function licenseSatisfies(heldClass: string | null | undefined, requiredClass: string) {
  if (!heldClass) return false;
  const normalizedHeld = heldClass.trim().toUpperCase();
  const normalizedReq = requiredClass.trim().toUpperCase();
  const allowed = LICENSE_RANK[normalizedReq] ?? [normalizedReq];
  return allowed.includes(normalizedHeld);
}

export async function listCustomerDocuments(userId: string) {
  return prisma.customerDocument.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" }
  });
}

export async function submitCustomerDocument(
  userId: string,
  input: {
    type: "IDENTITY" | "DRIVER_LICENSE";
    documentNumber: string;
    licenseClass?: string;
    fileUrl?: string;
    fileName?: string;
    expiresAt?: Date;
  }
) {
  if (input.type === "DRIVER_LICENSE" && !input.licenseClass) {
    throw new ApiError(422, "LICENSE_CLASS_REQUIRED", "Vui lòng chọn hạng giấy phép lái xe.");
  }
  const key = `customers/${userId}/${input.type}/${randomUUID()}-${(input.fileName ?? "kyc.png").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  return prisma.customerDocument.create({
    data: {
      userId,
      type: input.type,
      documentNumber: input.documentNumber,
      licenseClass: input.licenseClass?.toUpperCase(),
      fileUrl: input.fileUrl ?? storageReference(key),
      originalName: input.fileName ?? `${input.type}.png`,
      expiresAt: input.expiresAt,
      status: "PENDING"
    }
  });
}

export async function createCustomerDocumentUpload(
  userId: string,
  input: {
    type: "IDENTITY" | "DRIVER_LICENSE";
    documentNumber: string;
    licenseClass?: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    expiresAt?: Date;
  }
) {
  if (input.type === "DRIVER_LICENSE" && !input.licenseClass) {
    throw new ApiError(422, "LICENSE_CLASS_REQUIRED", "Vui lòng chọn hạng giấy phép lái xe.");
  }
  const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `customers/${userId}/${input.type}/${randomUUID()}-${safeName}`;
  const uploadUrl = await signedUploadUrl(key, input.mimeType, input.fileSize);
  const document = await prisma.customerDocument.create({
    data: {
      userId,
      type: input.type,
      documentNumber: input.documentNumber,
      licenseClass: input.licenseClass?.toUpperCase(),
      fileUrl: storageReference(key),
      objectKey: isObjectStorageConfigured() ? key : null,
      originalName: input.fileName,
      mimeType: input.mimeType,
      fileSize: input.fileSize,
      expiresAt: input.expiresAt,
      status: "PENDING"
    }
  });
  return { document, uploadUrl, expiresInSeconds: uploadUrl ? 900 : 0 };
}

export async function verifyCustomerSelfDriveKyc(
  userId: string,
  requiredLicenseClass: string,
  returnAt: Date,
  db: Prisma.TransactionClient = prisma as unknown as Prisma.TransactionClient
) {
  const docs = await db.customerDocument.findMany({
    where: {
      userId,
      status: "APPROVED",
      OR: [{ expiresAt: null }, { expiresAt: { gt: returnAt } }]
    }
  });
  const hasIdentity = docs.some((doc) => doc.type === "IDENTITY");
  const hasLicense = docs.some(
    (doc) => doc.type === "DRIVER_LICENSE" && licenseSatisfies(doc.licenseClass, requiredLicenseClass)
  );
  if (!hasIdentity || !hasLicense) {
    throw new ApiError(
      422,
      "KYC_NOT_APPROVED",
      `Thue tu lai yeu cau ho so CCCD va GPLX hang ${requiredLicenseClass} da duoc duyet va con han`
    );
  }
}

export async function listAllCustomerKyc(query: {
  search?: string;
  status?: string;
  page: number;
  limit: number;
}) {
  await prisma.customerDocument.updateMany({
    where: { expiresAt: { lt: new Date() }, status: "APPROVED" },
    data: { status: "EXPIRED" }
  });
  const search = query.search?.trim();
  const where = {
    AND: [
      query.status ? { status: query.status as never } : {},
      search
        ? {
            OR: [
              { documentNumber: { contains: search } },
              { licenseClass: { contains: search } },
              {
                user: {
                  OR: [{ fullName: { contains: search } }, { phone: { contains: search } }]
                }
              }
            ]
          }
        : {}
    ]
  };
  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    prisma.customerDocument.findMany({
      where,
      include: { user: { select: { id: true, fullName: true, phone: true, email: true } } },
      orderBy: { createdAt: "desc" },
      skip,
      take: query.limit
    }),
    prisma.customerDocument.count({ where })
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export async function getCustomerDocumentDownloadUrl(id: string, userId: string, staff = false) {
  const doc = await prisma.customerDocument.findUnique({ where: { id } });
  if (!doc || (!staff && doc.userId !== userId)) {
    throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Không tìm thấy hồ sơ xác minh.");
  }
  if (!doc.objectKey || !isObjectStorageConfigured()) {
    return { url: doc.fileUrl, expiresInSeconds: 300 };
  }
  return { url: await signedDownloadUrl(doc.objectKey), expiresInSeconds: 300 };
}

export async function reviewCustomerKyc(
  id: string,
  actorId: string,
  input: { status: "APPROVED" | "REJECTED"; reason?: string }
) {
  const doc = await prisma.customerDocument.findUnique({ where: { id } });
  if (!doc) throw new ApiError(404, "DOCUMENT_NOT_FOUND", "Không tìm thấy hồ sơ xác minh.");
  if (input.status === "APPROVED") await verifyUploadedDocument(doc);
  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.customerDocument.update({
      where: { id },
      data: {
        status: input.status,
        rejectionReason: input.status === "REJECTED" ? input.reason : null,
        reviewedById: actorId,
        reviewedAt: new Date(),
        verifiedAt: input.status === "APPROVED" ? new Date() : null
      }
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: input.status === "APPROVED" ? "KYC_APPROVED" : "KYC_REJECTED",
        entityType: "CUSTOMER_DOCUMENT",
        entityId: id,
        metadata: { userId: doc.userId, type: doc.type, reason: input.reason }
      }
    });
    return res;
  });
  await createNotification({
    userId: doc.userId,
    title: input.status === "APPROVED" ? "Hồ sơ KYC đã được duyệt" : "Hồ sơ KYC bị từ chối",
    body: input.reason ?? `${doc.type} (${doc.documentNumber}): ${input.status}`,
    data: { url: "/customer" },
    push: true
  });
  return updated;
}
