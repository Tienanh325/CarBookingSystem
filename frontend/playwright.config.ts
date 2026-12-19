import { defineConfig, devices } from "@playwright/test";

export function browserConfig(mode: "dev" | "preview") {
  const skipWebServer = process.env.PLAYWRIGHT_SKIP_WEB_SERVER === "1";
  const apiPort = Number(process.env.PLAYWRIGHT_API_PORT ?? 4000);
  const webPort = Number(process.env.PLAYWRIGHT_WEB_PORT ?? (mode === "preview" ? 4173 : 5173));
  const apiOrigin = `http://127.0.0.1:${apiPort}`;
  const webOrigin = `http://127.0.0.1:${webPort}`;

  return defineConfig({
    metadata: { viaProxy: mode === "preview" },
    testDir: "./tests",
    timeout: 30_000,
    fullyParallel: false,
    workers: 2,
    reporter: "line",
    use: {
      baseURL: webOrigin,
      trace: "retain-on-failure"
    },
    projects: [
      {
        name: "desktop-chromium",
        use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }
      },
      {
        name: "mobile-chromium",
        use: { ...devices["iPhone 13"], browserName: "chromium" }
      }
    ],
    webServer: skipWebServer
      ? undefined
      : [
          {
            command: "npm --prefix ../backend run dev",
            url: `${apiOrigin}/ready`,
            // Both browser projects share a single loopback IP for all their test accounts.
            env: {
              PORT: String(apiPort),
              APP_ORIGIN: webOrigin,
              NODE_ENV: "test",
              API_RATE_LIMIT: "1800",
              TEST_AUTH_RATE_LIMIT: "120"
            },
            reuseExistingServer: false,
            timeout: 30_000
          },
          {
            command: `npm run ${mode} -- --host 127.0.0.1 --port ${webPort} --strictPort`,
            url: webOrigin,
            env: { GORENT_API_PROXY: apiOrigin },
            reuseExistingServer: false,
            timeout: 30_000
          }
        ]
  });
}

export default browserConfig("dev");
