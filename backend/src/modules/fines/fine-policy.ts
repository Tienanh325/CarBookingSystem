import { createHash } from "node:crypto";
import { z } from "zod";
import type { FineStatus } from "@prisma/client";
import { uploadProofSchema } from "../../integrations/evidence";
import { ApiError } from "../../utils/api-error";

const amount = z.number().int().positive().max(9999999999);
const note = z.string().trim().min(5).max(1000);
const version = z.number().int().positive();
export const fineParams = z.object({ id: z.string().uuid(), fineId: z.string().uuid() });
export const fileParams = z.object({
  id: z.string().uuid(),
  kind: z.enum(["NOTICE", "ADVANCE", "APPEAL", "PAYMENT"])
});
export const statuses = [
  "VERIFY",
  "NOTIFIED",
  "APPEALED",
  "ACCEPTED",
  "PAYMENT_REVIEW",
  "SETTLED",
  "DISMISSED"
] as const;
export const queueQuery = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  status: z.enum(statuses).optional(),
  search: z.string().trim().max(100).optional()
});
export const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const identifier = z
  .string()
  .trim()
  .max(100)
  .refine((s) => normalize(s).length >= 3, "Nhập mã gồm ít nhất 3 chữ hoặc số.");
export const noticeSchema = z
  .object({
    issuer: z
      .string()
      .trim()
      .min(3)
      .max(180)
      .refine((s) => normalize(s).length >= 3),
    noticeNo: identifier,
    plateNumber: z
      .string()
      .trim()
      .max(32)
      .refine((s) => normalize(s).length >= 4),
    occurredAt: z
      .string()
      .datetime({ offset: true })
      .transform((s) => new Date(s)),
    location: z.string().trim().min(3).max(255),
    violation: z.string().trim().min(3).max(500),
    amount,
    upload: uploadProofSchema
  })
  .strict();
export const decisionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("DISMISS"), version, note }).strict(),
  z
    .object({
      action: z.literal("ASSIGN"),
      version,
      note,
      responsible: z.enum(["CUSTOMER", "DRIVER", "OWNER"]),
      payee: z.enum(["AUTHORITY", "OWNER", "PLATFORM"]),
      amount,
      checked: z.literal(true),
      priorChargeCheck: note.optional(),
      upload: uploadProofSchema.optional()
    })
    .strict()
]);
export const responseSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ACCEPT"), version, amount }).strict(),
  z.object({ action: z.literal("APPEAL"), version, note, upload: uploadProofSchema.optional() }).strict(),
  z.object({ action: z.literal("PAY_WALLET"), version, amount }).strict(),
  z
    .object({
      action: z.literal("SUBMIT_RECEIPT"),
      version,
      amount,
      reference: identifier,
      upload: uploadProofSchema
    })
    .strict()
]);
export const reconcileSchema = z
  .object({ version, action: z.enum(["CONFIRM", "REJECT"]), amount, note, reference: identifier })
  .strict();
export type Command =
  z.infer<typeof decisionSchema> | z.infer<typeof responseSchema> | z.infer<typeof reconcileSchema>;
export type Notice = z.infer<typeof noticeSchema>;
export type Stage = z.infer<typeof fileParams>["kind"];
export function noticeKey(issuer: string, noticeNo: string) {
  return createHash("sha256")
    .update(normalize(issuer) + "|" + normalize(noticeNo))
    .digest("hex");
}
const allowed: Record<Command["action"], FineStatus[]> = {
  ASSIGN: ["VERIFY", "APPEALED"],
  DISMISS: ["VERIFY", "NOTIFIED", "APPEALED", "ACCEPTED"],
  ACCEPT: ["NOTIFIED"],
  APPEAL: ["NOTIFIED", "ACCEPTED"],
  PAY_WALLET: ["ACCEPTED"],
  SUBMIT_RECEIPT: ["ACCEPTED"],
  CONFIRM: ["PAYMENT_REVIEW"],
  REJECT: ["PAYMENT_REVIEW"]
};
export function assertTransition(
  fine: {
    version: number;
    status: FineStatus;
    amount: unknown;
    dueAmount: unknown;
    paymentRef: string | null;
  },
  cmd: Command
) {
  if (cmd.version !== fine.version || !allowed[cmd.action].includes(fine.status))
    throw new ApiError(
      409,
      "FINE_CHANGED",
      "Hồ sơ đã thay đổi hoặc đã xử lý. Hãy tải lại trước khi tiếp tục."
    );
  if (cmd.action === "ASSIGN") {
    if (cmd.amount > Number(fine.amount))
      throw new ApiError(422, "FINE_LIMIT", "Khoản phải nộp không được vượt số tiền trên thông báo.");
    if (cmd.responsible === cmd.payee)
      throw new ApiError(422, "FINE_SELF", "Không thể yêu cầu chủ xe hoàn tiền cho chính mình.");
  } else if ("amount" in cmd && cmd.amount !== Number(fine.dueAmount))
    throw new ApiError(409, "FINE_AMOUNT", "Số tiền chưa khớp với kết luận.");
  if ((cmd.action === "CONFIRM" || cmd.action === "REJECT") && normalize(cmd.reference) !== fine.paymentRef)
    throw new ApiError(409, "FINE_REFERENCE", "Mã giao dịch chưa khớp với biên lai.");
}
type Trip = {
  actualStartAt: Date | null;
  actualReturnAt: Date | null;
  vehicle: { id: string; plateNumber: string } | null;
  legs: { sequence: number; vehicleId: string; vehicleLabel: string; startAt: Date; endAt: Date | null }[];
};
export function identifyVehicle(trip: Trip, at: Date, plate: string) {
  if (
    !trip.actualStartAt ||
    !trip.actualReturnAt ||
    at < trip.actualStartAt ||
    at >= trip.actualReturnAt ||
    at > new Date()
  )
    throw new ApiError(
      422,
      "FINE_TIME",
      "Thời điểm vi phạm phải nằm trong thời gian nhận và trả xe thực tế."
    );
  const leg = trip.legs.find((l) => l.startAt <= at && l.endAt && at < l.endAt);
  const vehicle = trip.legs.length
    ? leg
      ? { id: leg.vehicleId, plateNumber: leg.vehicleLabel.split(" – ").at(-1)! }
      : null
    : trip.vehicle;
  if (!vehicle || normalize(vehicle.plateNumber) !== normalize(plate))
    throw new ApiError(422, "FINE_VEHICLE", "Biển số không khớp với xe được sử dụng tại thời điểm vi phạm.");
  return { vehicleId: vehicle.id, plateNumber: vehicle.plateNumber, legSequence: leg?.sequence ?? null };
}
