import { describe, it, expect } from "vitest";
import {
  assertTransition,
  identifyVehicle,
  noticeKey,
  responseSchema
} from "../src/modules/fines/fine-policy";
const trip = {
  actualStartAt: new Date(100),
  actualReturnAt: new Date(300),
  vehicle: { id: "b", plateNumber: "30B-222.22" },
  legs: [
    {
      vehicleId: "a",
      sequence: 1,
      startAt: new Date(100),
      endAt: new Date(200),
      vehicleLabel: "Xe A – 30A-111.11"
    },
    {
      vehicleId: "b",
      sequence: 2,
      startAt: new Date(200),
      endAt: new Date(300),
      vehicleLabel: "Xe B – 30B-222.22"
    }
  ]
};
describe("5.6 phạt nguội", () => {
  it("chuẩn hóa số thông báo và đơn vị", () =>
    expect(noticeKey("Đơn vị A", "TB-123/26")).toBe(noticeKey("đơn vị a", "tb 12326")));
  it("đúng chặng và lấy xe mới ở mốc bàn giao", () => {
    expect(identifyVehicle(trip, new Date(199), "30a11111").vehicleId).toBe("a");
    expect(identifyVehicle(trip, new Date(200), "30B22222").legSequence).toBe(2);
    expect(() => identifyVehicle(trip, new Date(200), "30a11111")).toThrow();
  });
  it.each([99, 300, 301])("chặn thời điểm ngoài chuyến %s", (ms) =>
    expect(() => identifyVehicle(trip, new Date(ms), "30B22222")).toThrow()
  );
  it.each(["VERIFY", "NOTIFIED", "APPEALED", "PAYMENT_REVIEW", "SETTLED", "DISMISSED"] as const)(
    "chặn thu ví ở %s",
    (status) =>
      expect(() =>
        assertTransition(
          { version: 1, status, amount: 100, dueAmount: 100, paymentRef: null },
          { version: 1, action: "PAY_WALLET", amount: 100 }
        )
      ).toThrow()
  );
  it("chặn khách tự quyết định hoặc giả mạo số tiền lẻ", () => {
    expect(responseSchema.safeParse({ version: 1, action: "CONFIRM", amount: 200 }).success).toBe(false);
    expect(responseSchema.safeParse({ version: 1, action: "PAY_WALLET", amount: 0.5 }).success).toBe(false);
  });
});
