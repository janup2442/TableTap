import { expect, test } from "@playwright/test";

test("home page renders, fits the screen and sends security headers", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // No horizontal scrolling at any viewport (mobile-first rule).
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // Light theme only.
  const scheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  expect(scheme).toBe("light");

  const headers = response!.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("invalid table number shows not-found page", async ({ page }) => {
  const response = await page.goto("/t/0");
  // Next.js 16 PPR streams <Suspense> before notFound(), so status may be 200 or 404.
  expect([200, 404]).toContain(response?.status());
  await expect(page.getByRole("heading", { name: "Table not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "View pickup menu" })).toBeVisible();
});
