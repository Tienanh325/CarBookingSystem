import { prisma } from "../../config/prisma";
import { uploadEvidence } from "../../integrations/evidence";
import { signedDownloadUrl } from "../../integrations/object-storage.service";
import { asyncHandler } from "../../utils/async-handler";
import { ApiError } from "../../utils/api-error";
import { ok } from "../../utils/response";
import { getRentalById } from "./rental.service";
export function uploadInspection(role: "OWNER" | "DRIVER" | "STAFF") {
  return asyncHandler(async (req, res) => {
    const user = req.auth!.userId,
      id = String(req.params.id),
      stage = req.params.stage;
    const rental = await prisma.rentalBooking.findFirst({
      where: {
        id,
        ...(role === "OWNER"
          ? { owner: { userId: user } }
          : role === "DRIVER"
            ? { driver: { userId: user } }
            : {})
      },
      select: { status: true, legs: { orderBy: { sequence: "desc" }, take: 1, select: { sequence: true } } }
    });
    if (!rental) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê thuộc quyền xử lý.");
    if (
      !(
        stage === "CHECK_IN"
          ? ["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"]
          : stage === "CHECK_OUT"
            ? ["IN_RENTAL", "OVERDUE"]
            : role === "STAFF" && (stage === "SWAP_OUT" || stage === "SWAP_IN")
              ? ["IN_RENTAL"]
              : []
      ).includes(rental.status)
    )
      throw new ApiError(409, "INSPECTION_STAGE", "Đơn chưa ở bước giao hoặc trả xe tương ứng.");
    res.json(
      ok(
        await uploadEvidence(
          "rentals/" +
            id +
            "/" +
            stage +
            "/" +
            user +
            (stage === "CHECK_OUT" && rental.legs.length ? "/leg-" + rental.legs[0].sequence : ""),
          req.body,
          req.header("content-type") ?? ""
        )
      )
    );
  });
}
export const viewInspection = asyncHandler(async (req, res) => {
  const rental = await getRentalById(String(req.params.id), req.auth!.userId, req.auth!.roles);
  const match = /^([0-9a-f-]{36})-(incoming|outgoing)$/.exec(String(req.params.photoId));
  if (match) {
    const change = await prisma.rentalOperation.findFirst({
      where: { id: match[1], rentalId: rental.id, kind: "VEHICLE_CHANGE" }
    });
    const key = (change?.payload as { handover?: Record<string, { photoKey: string }> } | undefined)
      ?.handover?.[match[2]]?.photoKey;
    if (!key) throw new ApiError(404, "PHOTO_NOT_FOUND", "Không tìm thấy ảnh bàn giao.");
    res.set("Cache-Control", "no-store").json(ok({ url: await signedDownloadUrl(key) }));
    return;
  }
  const photo = rental.inspections.flatMap((i) => i.photos).find((p) => p.id === req.params.photoId);
  if (!photo?.objectKey) throw new ApiError(404, "PHOTO_NOT_FOUND", "Không tìm thấy ảnh của đơn này.");
  res.set("Cache-Control", "no-store").json(ok({ url: await signedDownloadUrl(photo.objectKey) }));
});
