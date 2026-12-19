import type { Prisma } from "@prisma/client";
import { ApiError } from "../../utils/api-error";

// Previously approved vehicles without uploaded records remain on their existing approval.
export function dossierValidThrough(end: Date): Prisma.VehicleWhereInput {
  return {
    OR: [
      { ownershipType: "PLATFORM" },
      { documents: { none: { objectKey: { not: null } } } },
      {
        AND: ["VEHICLE_REGISTRATION", "INSPECTION", "INSURANCE"].map((type) => ({
          documents: {
            some: {
              type,
              status: "APPROVED",
              objectKey: { not: null },
              OR: [
                { expiresAt: { gt: end } },
                ...(type === "VEHICLE_REGISTRATION" ? [{ expiresAt: null }] : [])
              ]
            }
          }
        }))
      }
    ]
  };
}
export async function requireCurrentDossier(
  db: {
    vehicle: {
      findFirst(args: {
        where: Prisma.VehicleWhereInput;
        select: { id: true };
      }): PromiseLike<{ id: string } | null>;
    };
  },
  id: string,
  end: Date
) {
  const valid = await db.vehicle.findFirst({
    where: { id, ...dossierValidThrough(end) },
    select: { id: true }
  });
  if (!valid)
    throw new ApiError(
      422,
      "VEHICLE_DOCUMENTS_INVALID",
      "Hồ sơ xe chưa đủ hoặc giấy tờ không còn hiệu lực đến ngày trả xe."
    );
}
