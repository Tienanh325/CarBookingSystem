import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/api-error";
import { emitAdmin, emitToUser } from "../../realtime/socket";
import { lockRentalForChange } from "./rental-lock";
import { rateRentalSchema, type RatingInput } from "./rental.schemas";

const fields = [
  ["vehicleId", "vehicleScore", "comment", "Xe"],
  ["ownerId", "ownerScore", "ownerComment", "Chủ xe"],
  ["driverId", "driverScore", "driverComment", "Tài xế"]
] as const;
export function evaluateRating(
  trip: { vehicleId: string | null; ownerId: string | null; driverId: string | null },
  input: RatingInput
) {
  const scores: number[] = [];
  const notes: string[] = [];
  for (const [target, score, comment, label] of fields) {
    const value = input[score];
    if (!trip[target]) {
      if (value !== undefined || input[comment])
        throw new ApiError(
          422,
          "RATING_TARGET_INVALID",
          "Đơn này không có mục đánh giá " + label.toLowerCase() + "."
        );
      continue;
    }
    if (value === undefined)
      throw new ApiError(422, "RATING_SCORE_REQUIRED", "Vui lòng chấm điểm " + label.toLowerCase() + ".");
    scores.push(value);
    notes.push(label + " " + value + "/5" + (input[comment] ? " · " + input[comment] : ""));
  }
  if (!scores.length) throw new ApiError(422, "RATING_EMPTY", "Đơn này không có đối tượng để đánh giá.");
  const lowest = Math.min(...scores);
  return {
    priority: lowest <= 2 ? ("HIGH" as const) : lowest === 3 ? ("MEDIUM" as const) : null,
    description: notes.join("\n")
  };
}

export async function rateRental(rentalId: string, customerId: string, payload: RatingInput) {
  const input = rateRentalSchema.parse(payload);
  const result = await prisma.$transaction(
    async (tx) => {
      await lockRentalForChange(tx, rentalId, customerId);
      const rental = await tx.rentalBooking.findUniqueOrThrow({
        where: { id: rentalId },
        include: { rating: true, owner: { select: { userId: true } }, driver: { select: { userId: true } } }
      });
      if (rental.status !== "COMPLETED")
        throw new ApiError(409, "RENTAL_NOT_COMPLETED", "Chỉ có thể đánh giá chuyến đã hoàn thành.");
      if (rental.rating) throw new ApiError(409, "RENTAL_ALREADY_RATED", "Bạn đã đánh giá chuyến này.");
      const { vehicleId, ownerId, driverId } = rental;
      const { priority, description } = evaluateRating(rental, input);
      // Serialize shared targets in a fixed order before inserting. Each aggregate sees the previous commit.
      if (vehicleId)
        await tx.vehicle.update({ where: { id: vehicleId }, data: { ratingCount: { increment: 1 } } });
      if (ownerId)
        await tx.ownerProfile.update({ where: { id: ownerId }, data: { ratingCount: { increment: 1 } } });
      if (driverId)
        await tx.driverProfile.update({ where: { id: driverId }, data: { ratingCount: { increment: 1 } } });
      const rating = await tx.rating.create({
        data: { rentalId, fromUserId: customerId, vehicleId, ownerId, driverId, ...input }
      });
      if (vehicleId) {
        const stats = await tx.rating.aggregate({
          where: { vehicleId },
          _avg: { vehicleScore: true },
          _count: { vehicleScore: true }
        });
        await tx.vehicle.update({
          where: { id: vehicleId },
          data: { ratingAvg: stats._avg.vehicleScore ?? 0, ratingCount: stats._count.vehicleScore }
        });
      }
      if (ownerId) {
        const stats = await tx.rating.aggregate({
          where: { ownerId },
          _avg: { ownerScore: true },
          _count: { ownerScore: true }
        });
        await tx.ownerProfile.update({
          where: { id: ownerId },
          data: { ratingAvg: stats._avg.ownerScore ?? 0, ratingCount: stats._count.ownerScore }
        });
      }
      if (driverId) {
        const stats = await tx.rating.aggregate({
          where: { driverId },
          _avg: { driverScore: true },
          _count: { driverScore: true }
        });
        await tx.driverProfile.update({
          where: { id: driverId },
          data: { ratingAvg: stats._avg.driverScore ?? 0, ratingCount: stats._count.driverScore }
        });
      }
      const feedback = priority
        ? await tx.supportTicket.create({
            data: {
              ticketNo: "DG-" + rating.id,
              rentalId,
              customerId,
              subject: "Đánh giá cần xử lý · " + rental.bookingCode,
              description,
              priority
            },
            select: { ticketNo: true, status: true, resolution: true }
          })
        : null;
      return { rating, feedback, recipients: [customerId, rental.owner?.userId, rental.driver?.userId] };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );
  emitAdmin();
  for (const id of result.recipients)
    if (id) emitToUser(id, "rental.rating.updated", { rentalId, status: "COMPLETED" });
  return { ...result.rating, feedback: result.feedback };
}
