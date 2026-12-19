import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { checkInPayloadSchema, rentalHistoryQuerySchema } from "../src/modules/rentals/rental.schemas";

describe("Request validation before writing rental or payment data", () => {
  const app = createApp();
  it("rejects malformed JSON without returning request content", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .type("json")
      .send('{"password":"private-example",');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_BODY");
    expect(response.text).not.toContain("private-example");
  });
  it("rejects a body above the JSON limit and still serves the next request", async () => {
    const response = await request(app)
      .post("/api/rentals/estimate")
      .send({ notes: "a".repeat(1024 * 1024) });
    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe("BODY_TOO_LARGE");
    expect((await request(app).get("/health")).status).toBe(200);
  });
  it("returns a client error on unsupported content encoding", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .type("json")
      .set("Content-Encoding", "unknown")
      .send("{}");
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe("UNSUPPORTED_ENCODING");
  });
  it("rejects a damaged gzip body without exposing decompression errors", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .type("json")
      .set("Content-Encoding", "gzip")
      .send("invalid-gzip");
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ code: "INVALID_BODY", message: expect.any(String) });
  });
  it("rejects forms exceeding the parameter limit before validating credentials", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .type("form")
      .send(Array(1001).fill("field=1").join("&"));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("BODY_TOO_LARGE");
  });
  it("does not pass a nested form field as a login identifier", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .type("form")
      .send("phone%5B0%5D=0912345678&password=example");
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
  it("preserves rental history pagination and rejects ambiguous scopes", () => {
    expect(rentalHistoryQuerySchema.parse({ as: "customer", page: "2", limit: "10" })).toEqual({
      as: "customer",
      page: 2,
      limit: 10
    });
    expect(rentalHistoryQuerySchema.safeParse({ as: ["customer", "owner"] }).success).toBe(false);
  });
  it("enforces the handover photo count without dropping valid files", () => {
    const photo = {
      key: "rentals/example/customer/CHECK_IN/image",
      size: 123,
      mimeType: "image/png",
      signature: "a".repeat(64),
      expires: Date.now() + 60000,
      angle: "FRONT"
    };
    const input = { odometerKm: 12345, fuelLevelPct: 80, photos: Array(12).fill(photo) };
    expect(checkInPayloadSchema.parse(input).photos).toHaveLength(12);
    expect(checkInPayloadSchema.safeParse({ ...input, photos: [...input.photos, photo] }).success).toBe(
      false
    );
  });
});
