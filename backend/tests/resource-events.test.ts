import { describe, expect, it } from "vitest";
import { paginationSchema } from "../src/utils/pagination";
describe("history pagination input", () => {
  it("applies defaults and accepts query string integers", () => {
    expect(paginationSchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paginationSchema.parse({ page: "2", limit: "10" })).toEqual({ page: 2, limit: 10 });
  });
  it.each([{ page: 0 }, { page: 1.2 }, { page: 1000001 }, { limit: 0 }, { limit: 101 }, { page: "NaN" }])(
    "rejects invalid bounds %j",
    (input) => {
      expect(paginationSchema.safeParse(input).success).toBe(false);
    }
  );
});
