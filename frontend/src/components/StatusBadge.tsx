import type { ReactNode } from "react";

export type BadgeTone = "success" | "warning" | "danger" | "info" | "neutral" | "violet";

export function statusTone(status: string): BadgeTone {
  if (
    [
      "COMPLETED",
      "APPROVED",
      "PAID",
      "ACTIVE",
      "ONLINE",
      "RESOLVED",
      "MATCHED",
      "EXACT",
      "CONFIRMED"
    ].includes(status)
  ) {
    return "success";
  }
  if (
    status.startsWith("CANCELLED") ||
    [
      "REJECTED",
      "FAILED",
      "LOCKED",
      "EXPIRED",
      "EXPIRED_WEBHOOK",
      "REFERENCE_NOT_FOUND",
      "DISPUTED",
      "OVERDUE",
      "WAIVED"
    ].includes(status)
  ) {
    return "danger";
  }
  if (
    [
      "PENDING",
      "PENDING_PAYMENT",
      "PENDING_CONFIRMATION",
      "REVIEW_REQUIRED",
      "UNDERPAID",
      "RETURN_INSPECTION",
      "REFUND_PENDING",
      "SUSPENDED"
    ].includes(status)
  ) {
    return "warning";
  }
  if (["IN_RENTAL", "DRIVER_ASSIGNED", "READY_FOR_HANDOVER", "AUTHORIZED", "BUSY"].includes(status)) {
    return "info";
  }
  if (["PARTNER", "SPLIT", "WITHDRAWAL"].includes(status)) {
    return "violet";
  }
  return "neutral";
}

export function StatusBadge({ children, tone = "neutral" }: { children: ReactNode; tone?: BadgeTone }) {
  return <span className={`status-badge status-${tone}`}>{children}</span>;
}
