import { describe, expect, it } from "vitest";
import { eventConflicts, overlaps, type ScheduleEvent } from "../src/modules/scheduling/schedule-conflicts";
import {
  scheduleQuerySchema,
  maintenanceSchema,
  maintenanceUpdateSchema,
  conflictCheckSchema
} from "../src/modules/scheduling/schedule.schemas";

const at = (hours: number) => new Date(Date.UTC(2026, 11, 16, hours));
const event = (
  id: string,
  start: number,
  end: number,
  extra: Partial<ScheduleEvent> = {}
): ScheduleEvent => ({
  id,
  recordId: id,
  startAt: at(start),
  endAt: at(end),
  kind: "RENTAL",
  vehicleId: "car",
  driverId: "driver",
  bufferMinutes: 60,
  locking: true,
  label: id,
  status: "CONFIRMED",
  vehicleLabel: "Xe",
  driverLabel: "Tài xế",
  ...extra
});
describe("operational schedule boundaries", () => {
  it("allows touching times without a buffer and detects real overlap", () => {
    expect(overlaps(at(8), at(9), at(9), at(10))).toBe(false);
    expect(overlaps(at(8), at(10), at(9), at(11))).toBe(true);
    expect(overlaps(at(9), at(11), at(8), at(10))).toBe(true);
  });
  it("applies one vehicle preparation interval rather than doubling it", () => {
    expect(eventConflicts([event("a", 8, 10), event("b", 11, 12)]).total).toBe(0);
    const result = eventConflicts([event("a", 8, 10), event("b", 10, 12)]);
    expect(result.items).toEqual([{ firstId: "a", secondId: "b", resource: "VEHICLE", resourceId: "car" }]);
  });
  it("checks driver overlap across different vehicles and driver-only trips", () => {
    const result = eventConflicts([event("a", 8, 11), event("b", 9, 12, { vehicleId: null })]);
    expect(result.items[0].resource).toBe("DRIVER");
    expect(result.total).toBe(1);
  });
  it("checks preparation gaps on either side of maintenance", () => {
    const block = event("block", 10, 11, { kind: "BLOCK", driverId: null });
    expect(eventConflicts([event("before", 8, 10), block]).total).toBe(1);
    expect(eventConflicts([block, event("after", 11, 13)]).total).toBe(1);
    expect(eventConflicts([block, event("after", 12, 13)]).total).toBe(0);
  });
  it("allows adjacent blocks without imposing a rental preparation interval", () => {
    expect(
      eventConflicts([
        event("a", 8, 9, { kind: "BLOCK", driverId: null }),
        event("b", 9, 10, { kind: "BLOCK", driverId: null })
      ]).total
    ).toBe(0);
  });
  it("does not flag completed, cancelled or expired holds marked inactive", () => {
    expect(eventConflicts([event("a", 8, 12), event("b", 8, 12, { locking: false })]).total).toBe(0);
  });
  it("reports truncation explicitly when there are more than 200 conflicts", () => {
    const result = eventConflicts(Array.from({ length: 25 }, (_, i) => event(String(i), 8, 12)));
    expect(result.total).toBe(600);
    expect(result.items).toHaveLength(200);
    expect(result.truncated).toBe(true);
  });
});
describe("schedule request validation", () => {
  const input = { startAt: "2026-12-16T08:00:00+07:00", endAt: "2026-12-16T09:00:00+07:00" };
  const vehicleId = "123e4567-e89b-42d3-a456-426614174000";
  it("normalizes Vietnam dates and defaults to active reservations", () => {
    const parsed = scheduleQuerySchema.parse(input);
    expect(parsed.startAt.toISOString()).toBe("2026-12-16T01:00:00.000Z");
    expect(parsed.includeInactive).toBe(false);
  });
  it("rejects ambiguous timezones, reversed periods and oversized calendar queries", () => {
    expect(scheduleQuerySchema.safeParse({ ...input, startAt: "2026-12-16T08:00:00" }).success).toBe(false);
    expect(scheduleQuerySchema.safeParse({ ...input, endAt: input.startAt }).success).toBe(false);
    expect(scheduleQuerySchema.safeParse({ ...input, endAt: "2027-03-16T08:00:00+07:00" }).success).toBe(
      false
    );
  });
  it("validates edits as strictly as creation and rejects empty resources", () => {
    expect(maintenanceSchema.safeParse({ ...input, vehicleId }).success).toBe(true);
    expect(maintenanceUpdateSchema.safeParse({ ...input, endAt: input.startAt }).success).toBe(false);
    expect(conflictCheckSchema.safeParse(input).success).toBe(false);
  });
  it("does not allow a maintenance check to exclude a rental or a rental check to ignore a block", () => {
    expect(
      conflictCheckSchema.safeParse({ ...input, vehicleId, kind: "BLOCK", excludeRentalId: vehicleId })
        .success
    ).toBe(false);
    expect(
      conflictCheckSchema.safeParse({ ...input, vehicleId, kind: "RENTAL", excludeBlockId: vehicleId })
        .success
    ).toBe(false);
  });
});
