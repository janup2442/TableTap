import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import Home from "./page";

test("home page shows the app name and the coming-soon notice", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { level: 1, name: "TableTap" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 2, name: "Menu coming soon" })).toBeDefined();
});
