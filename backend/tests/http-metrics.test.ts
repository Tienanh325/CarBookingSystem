import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { env } from "../src/config/env";

describe("Prometheus HTTP metrics", () => {
  const original = env.metricsToken;
  afterEach(() => {
    env.metricsToken = original;
  });

  it("requires the configured bearer token and exposes no metrics to unauthorized clients", async () => {
    env.metricsToken = "test-scrape-key";
    const app = createApp();
    await request(app).get("/metrics").expect(401, "");
    await request(app).get("/metrics").set("Authorization", "Bearer wrong").expect(401, "");
    const scrape = await request(app)
      .get("/metrics")
      .set("Authorization", "Bearer test-scrape-key")
      .expect(200);
    expect(scrape.text).toContain("# TYPE goride_http_requests_total counter");
    expect(scrape.text).not.toContain(env.metricsToken);
  });

  it("preserves the metric names, labels, counts and timing across app instances", async () => {
    env.metricsToken = undefined;
    const first = createApp();
    const second = createApp();
    await request(first).get("/health?private=secret-value").expect(200);
    await request(second).get("/health").expect(200);
    const scrape = await request(second).get("/metrics").expect(200);
    expect(scrape.headers["content-type"]).toMatch(/^text\/plain;.*\bversion=0\.0\.4\b/);
    expect(scrape.text).toContain("# TYPE goride_nodejs_version_info gauge");
    expect(scrape.text).toContain("# TYPE goride_http_request_duration_seconds histogram");
    const labels = '{method="GET",route="/health",status="200"}';
    expect(scrape.text.split("\n")).toContain("goride_http_requests_total" + labels + " 2");
    expect(scrape.text.split("\n")).toContain("goride_http_request_duration_seconds_count" + labels + " 2");
    expect(scrape.text).not.toContain("secret-value");
  });

  it("groups unknown paths without publishing identifiers in metric labels", async () => {
    env.metricsToken = undefined;
    const app = createApp();
    await request(app).get("/unknown/private-identifier").expect(404);
    await request(app).get("/unknown/second-identifier").expect(404);
    const scrape = await request(app).get("/metrics").expect(200);
    expect(scrape.text).not.toContain("private-identifier");
    expect(scrape.text).toContain(
      'goride_http_requests_total{method="GET",route="unmatched",status="404"} 2'
    );
  });
});
