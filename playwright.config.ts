import { defineConfig, devices } from "@playwright/test";

/**
 * E2E tests.
 * - Default: builds nothing, starts `next start` on port 3100 (run `npm run build` first).
 * - Against a Vercel preview: set E2E_BASE_URL, and VERCEL_AUTOMATION_BYPASS_SECRET if the
 *   preview is protected (Vercel > Project > Deployment Protection > Protection Bypass for Automation).
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    extraHTTPHeaders: bypass
      ? { "x-vercel-protection-bypass": bypass, "x-vercel-set-bypass-cookie": "true" }
      : undefined,
  },
  projects: [
    // Customers: small Android phone. Chromium only, to keep installs small.
    { name: "phone", use: { ...devices["Pixel 5"], viewport: { width: 360, height: 740 } } },
    { name: "laptop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run start -- -p 3100",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 90_000,
      },
});
