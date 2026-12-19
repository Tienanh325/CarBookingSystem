import { describe, expect, it } from "vitest";
import { allocate, checkEnd } from "../src/modules/rentals/rental-legs";
describe("5.5 chia tiền thuê theo chặng", () => {
  it("chia theo thời gian, không nhân phí tối thiểu", () =>
    expect(allocate(1000000, [1, 3])).toEqual([250000, 750000]));
  it("phân bổ lẻ chính xác tới đồng kể cả tích vượt số nguyên an toàn", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([33, 34, 33]);
    for (const total of [0, 1, 9999999999])
      expect(allocate(total, [111111111, 2222222222, 3333333333]).reduce((n, v) => n + v, 0)).toBe(total);
  });
  it("từ chối chặng rỗng hoặc thời lượng âm", () => {
    for (const list of [[], [0], [2, -1]]) expect(() => allocate(100, list)).toThrow();
  });
  it("không cho đồng hồ lùi hay kết thúc trước khi nhận", () => {
    expect(() => checkEnd(new Date(0), 12, new Date(1), 11)).toThrow();
    expect(() => checkEnd(new Date(2), 12, new Date(1), 13)).toThrow();
  });
});
