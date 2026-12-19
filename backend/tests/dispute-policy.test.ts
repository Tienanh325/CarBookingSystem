import { describe, it, expect } from "vitest";
import { decideCharges, type Decision } from "../src/modules/admin/dispute-policy";
const charges = [
  { id: "a", amount: 200, status: "DISPUTED", description: "Vết xước" },
  { id: "b", amount: 20, status: "PROPOSED", description: "Cầu đường" }
];
const input: Decision = {
  version: 0,
  note: "Đối chiếu biên bản",
  responsibility: "SHARED",
  resolutions: [{ chargeId: "a", status: "RESOLVED", adjustedAmount: 50 }]
};
describe("Quyết định bồi thường", () => {
  it("giữ khoản ngoài tranh chấp và lưu số tiền ban đầu", () =>
    expect(decideCharges(charges, input)).toMatchObject([
      { original: 200, amount: 50 },
      { amount: 20, status: "CONFIRMED" }
    ]));
  it.each([-1, 0, 1.5, 200, 201, undefined])("từ chối mức giảm sai %s", (adjustedAmount) =>
    expect(() =>
      decideCharges(charges, { ...input, resolutions: [{ ...input.resolutions[0], adjustedAmount }] })
    ).toThrow()
  );
  it("không thu khi lỗi thuộc chủ xe", () => {
    expect(() => decideCharges(charges, { ...input, responsibility: "OWNER" })).toThrow();
    expect(
      decideCharges(charges, {
        ...input,
        responsibility: "OWNER",
        resolutions: [{ chargeId: "a", status: "WAIVED" }]
      })[0].amount
    ).toBe(0);
  });
  it("không điều chỉnh ngầm khi xác nhận", () =>
    expect(() =>
      decideCharges(charges, {
        ...input,
        responsibility: "CUSTOMER",
        resolutions: [{ ...input.resolutions[0], status: "CONFIRMED" }]
      })
    ).toThrow());
});
