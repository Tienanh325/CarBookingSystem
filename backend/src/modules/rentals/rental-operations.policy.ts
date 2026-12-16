// Versioned defaults: escalation never implies consent or a financial penalty.
export const operationsPolicy = {
  version: 1,
  noShowGraceMinutes: 60,
  ownerResponseHours: 2,
  handoverResponseHours: 2,
  returnResponseHours: 24,
  extensionResponseMinutes: 60,
  replacementResponseMinutes: 60
} as const;
export const beforeHandover = (status: string) =>
  ["CONFIRMED", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER"].includes(status);
export function responseDeadline(status: string, enteredAt: Date, pickupAt: Date) {
  const hours =
    status === "PENDING_CONFIRMATION"
      ? operationsPolicy.ownerResponseHours
      : status === "READY_FOR_HANDOVER"
        ? operationsPolicy.handoverResponseHours
        : status === "RETURN_INSPECTION"
          ? operationsPolicy.returnResponseHours
          : null;
  if (hours === null) return null;
  const at = new Date(enteredAt.getTime() + hours * 3_600_000);
  return status === "PENDING_CONFIRMATION" && pickupAt < at ? pickupAt : at;
}
export function noShowEligible(
  rental: { status: string; pickupAt: Date; actualStartAt: Date | null },
  now: Date
) {
  return (
    beforeHandover(rental.status) &&
    !rental.actualStartAt &&
    now.getTime() >= rental.pickupAt.getTime() + operationsPolicy.noShowGraceMinutes * 60_000
  );
}
