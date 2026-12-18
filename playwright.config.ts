import { defineConfig, devices } from "@playwright/test";

const remoteUrl = process.env.BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  fullyParallel: false,
  retries: remoteUrl ? 1 : 0,
  workers: 1,
  // Preview sites add cold starts and a network round trip to every action
  timeout: remoteUrl ? 90_000 : 30_000,
  expect: { timeout: remoteUrl ? 15_000 : 5_000 },
  reporter: [["html", { open: "never" }], ["list"]],
  use: {
    baseURL: remoteUrl ?? "http://localhost:3000",
    // Preview deployments sit behind Vercel Deployment Protection; without this header every page is Vercel's login
    ...(process.env.VERCEL_AUTOMATION_BYPASS_SECRET
      ? {
          extraHTTPHeaders: {
            "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
            "x-vercel-set-bypass-cookie": "true",
          },
        }
      : {}),
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  // Only spin up the dev server when running locally
  ...(remoteUrl
    ? {}
    : {
        webServer: {
          command: "node node_modules/next/dist/bin/next dev",
          url: "http://localhost:3000",
          reuseExistingServer: true,
          timeout: 120_000,
        },
      }),
});
