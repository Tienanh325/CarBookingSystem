import { z } from "zod";

const timestamp = z
  .string()
  .refine((value) => /(?:Z|[+-]\d{2}:\d{2})$/.test(value), "Thời gian phải có múi giờ")
  .transform((value) => new Date(value))
  .refine((value) => Number.isFinite(value.getTime()), "Thời gian không hợp lệ");
const dates = { startAt: timestamp, endAt: timestamp };
const ordered = (value: { startAt: Date; endAt: Date }) =>
  value.startAt instanceof Date && value.endAt instanceof Date && value.endAt > value.startAt;
export const scheduleQuerySchema = z
  .object({
    ...dates,
    vehicleId: z.string().uuid().optional(),
    driverId: z.string().uuid().optional(),
    includeInactive: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true")
  })
  .refine(ordered, "Giờ kết thúc phải sau giờ bắt đầu")
  .refine(
    (value) => ordered(value) && value.endAt.getTime() - value.startAt.getTime() <= 31 * 86400000,
    "Mỗi lần xem tối đa 31 ngày"
  );
const maintenanceFields = z.object({
  ...dates,
  vehicleId: z.string().uuid(),
  reason: z.enum(["MAINTENANCE", "REPAIR", "OWNER_USE", "OTHER"]).default("MAINTENANCE"),
  note: z.string().trim().max(255).optional()
});
export const maintenanceSchema = maintenanceFields.refine(ordered, "Giờ kết thúc phải sau giờ bắt đầu");
export const maintenanceUpdateSchema = maintenanceFields
  .omit({ vehicleId: true })
  .refine(ordered, "Giờ kết thúc phải sau giờ bắt đầu");
export const conflictCheckSchema = z
  .object({
    ...dates,
    kind: z.enum(["RENTAL", "BLOCK"]).default("RENTAL"),
    vehicleId: z.string().uuid().optional(),
    driverId: z.string().uuid().optional(),
    excludeRentalId: z.string().uuid().optional(),
    excludeBlockId: z.string().uuid().optional()
  })
  .refine(ordered, "Giờ kết thúc phải sau giờ bắt đầu")
  .refine((value) => !!value.vehicleId || !!value.driverId, "Chọn xe hoặc tài xế")
  .refine(
    (value) => value.kind !== "BLOCK" || (!!value.vehicleId && !value.driverId && !value.excludeRentalId),
    "Lịch bảo dưỡng phải chọn xe và không loại trừ đơn thuê"
  )
  .refine(
    (value) => value.kind !== "RENTAL" || !value.excludeBlockId,
    "Không được bỏ qua lịch bảo dưỡng khi kiểm tra đơn thuê"
  );
export const resourceQuerySchema = z.object({
  kind: z.enum(["vehicle", "driver"]),
  search: z.string().trim().max(100).default(""),
  page: z.coerce.number().int().min(1).max(100000).default(1)
});
