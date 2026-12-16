import type { Prisma } from "@prisma/client";
import { ApiError } from "../../utils/api-error";

// Acquire before any consistent read so concurrent handover/cancellation sees fresh state.
export async function lockRentalForChange(tx: Prisma.TransactionClient, id: string, customerId?: string) {
  const result = await tx.rentalBooking.updateMany({
    where: { id, ...(customerId ? { customerId } : {}) },
    data: { updatedAt: new Date() }
  });
  if (!result.count) throw new ApiError(404, "RENTAL_NOT_FOUND", "Không tìm thấy đơn thuê");
}
