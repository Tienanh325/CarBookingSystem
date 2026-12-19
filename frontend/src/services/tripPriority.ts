import { terminal, type RentalBooking } from "../types";

const order: Record<string, number> = {
  OVERDUE: 0,
  IN_RENTAL: 1,
  RETURN_INSPECTION: 2,
  READY_FOR_HANDOVER: 3,
  PENDING_PAYMENT: 4,
  PENDING_CONFIRMATION: 5,
  DRIVER_ASSIGNED: 6,
  CONFIRMED: 6,
  DISPUTED: 7
};
export function currentTrips(rows: RentalBooking[]) {
  return rows
    .filter((r) => !terminal(r.status))
    .sort(
      (a, b) =>
        (order[a.status] ?? 8) - (order[b.status] ?? 8) || Date.parse(a.pickupAt) - Date.parse(b.pickupAt)
    );
}
