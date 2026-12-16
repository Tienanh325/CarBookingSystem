import { defineConfig, devices } from "@playwright/test";

const skipWebServer = process.env.PLAYWRIGHT_SKIP_WEB_SERVER === "1";
const apiPort = Number(process.env.PLAYWRIGHT_API_PORT ?? 4000);
const webPort = Number(process.env.PLAYWRIGHT_WEB_PORT ?? 5173);
const apiOrigin = `http://127.0.0.1:${apiPort}`;
const webOrigin = `http://127.0.0.1:${webPort}`;

export default defineConfig({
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
          env: { PORT: String(apiPort), APP_ORIGIN: webOrigin },
          reuseExistingServer: false,
          timeout: 30_000
        },
        {
          command: `npm run dev -- --host 127.0.0.1 --port ${webPort} --strictPort`,
          url: webOrigin,
          env: { GORENT_API_PROXY: apiOrigin },
          reuseExistingServer: false,
          timeout: 30_000
        }
      ]
});
