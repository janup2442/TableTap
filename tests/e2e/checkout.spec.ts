import { expect, test } from "@playwright/test";

test("checkout empty state and /orders fit mobile and desktop", async ({
  page,
}) => {
  await page.goto("/checkout");
  await expect(
    page.getByRole("heading", { name: "Your cart is empty" }),
  ).toBeVisible();

  const checkoutOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(checkoutOverflow).toBeLessThanOrEqual(0);

  await page.goto("/orders");
  await expect(
    page.getByRole("heading", { name: "No orders yet" }),
  ).toBeVisible();

  const ordersOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(ordersOverflow).toBeLessThanOrEqual(0);
});

test("invalid order token shows not-found page", async ({ page }) => {
  const response = await page.goto("/order/not-a-valid-token");
  expect([200, 404]).toContain(response?.status());
  await expect(
    page.getByRole("heading", { name: "Order not found" }),
  ).toBeVisible();
});
