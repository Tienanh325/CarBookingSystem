import request from "supertest";
import { expect, it } from "vitest";
import { createApp } from "../src/app";
import { env } from "../src/config/env";

it("keeps a separate API limit for all routes including those outside authentication", async () => {
  const original = env.apiRateLimit;
  try {
    env.apiRateLimit = 2;
    const app = createApp();
    await request(app).get("/health").expect(200);
    await request(app).get("/api/auth/me").expect(401);
    const blocked = await request(app).get("/health").expect(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  } finally {
    env.apiRateLimit = original;
  }
});

it("limits authentication to 30 requests per minute by default without blocking other routes", async () => {
  const app = createApp();
  // Invalid forms exercise validation without looking up any account in MySQL.
  for (let i = 0; i < 30; i++) {
    await request(app).post("/api/auth/login").send({}).expect(422);
  }
  const blocked = await request(app).post("/api/auth/login").send({}).expect(429);
  expect(blocked.body.error.code).toBe("AUTH_RATE_LIMITED");
  expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  await request(app).get("/health").expect(200);
});
