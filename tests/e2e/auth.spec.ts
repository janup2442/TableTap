import { expect, test } from "@playwright/test";

test("login page renders cleanly on phone and laptop without horizontal scroll", async ({
  page,
}) => {
  const response = await page.goto("/login");
  expect(response?.status()).toBe(200);

  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("unauthenticated visitor to /dashboard/orders is redirected to /login", async ({
  page,
}) => {
  await page.goto("/dashboard/orders");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
