import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PublicMenuView } from "@/components/menu/PublicMenuView";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const SAMPLE_CAFE = {
  name: "Brew & Bite",
  address: "12 MG Road",
  phone: "9876543210",
  logo_path: null,
  accepting_orders: true,
};

const SAMPLE_CATEGORIES = [
  { id: "cat-1", name: "Drinks", sort_order: 0 },
  { id: "cat-2", name: "Snacks", sort_order: 1 },
];

const SAMPLE_ITEMS = [
  {
    id: "item-1",
    category_id: "cat-1",
    name: "Masala Chai",
    description: "Cardamom and ginger tea",
    price_paise: 3000,
    image_path: null,
    is_veg: true,
    available: true,
    sort_order: 0,
  },
  {
    id: "item-2",
    category_id: "cat-2",
    name: "Chicken Puff",
    description: "Flaky pastry",
    price_paise: 6000,
    image_path: null,
    is_veg: false,
    available: true,
    sort_order: 0,
  },
  {
    id: "item-3",
    category_id: "cat-2",
    name: "Cold Coffee",
    description: "",
    price_paise: 8000,
    image_path: null,
    is_veg: true,
    available: false,
    sort_order: 1,
  },
];

describe("PublicMenuView", () => {
  it("renders pickup mode, filters veg-only, hides Add on unavailable items, and updates cart", () => {
    render(
      <PublicMenuView
        mode={{ type: "pickup" }}
        cafe={SAMPLE_CAFE}
        table={null}
        categories={SAMPLE_CATEGORIES}
        items={SAMPLE_ITEMS}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Brew & Bite" })).toBeDefined();
    expect(screen.getByText("Pickup")).toBeDefined();
    expect(screen.getByText("Unavailable")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Add Cold Coffee" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Add Masala Chai" }));
    expect(window.localStorage.getItem("tabletap:cart:pickup")).toContain("Masala Chai");
    expect(screen.getByRole("button", { name: "View cart" })).toBeDefined();

    // Veg-only toggle hides Chicken Puff
    const vegButtons = screen.getAllByRole("button", { name: /Veg only/i });
    fireEvent.click(vegButtons[0]);
    expect(screen.queryByText("Chicken Puff")).toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: "Masala Chai" })).toBeDefined();
  });

  it("shows table badge in dine-in mode and paused notice when accepting_orders is false", () => {
    render(
      <PublicMenuView
        mode={{ type: "dine_in", tableNumber: 5 }}
        cafe={{ ...SAMPLE_CAFE, accepting_orders: false }}
        table={{ id: "t-5", number: 5, label: "Window" }}
        categories={SAMPLE_CATEGORIES}
        items={SAMPLE_ITEMS}
      />,
    );

    expect(screen.getByText("Table 5 · Window")).toBeDefined();
    expect(screen.getByText("Orders are currently paused")).toBeDefined();
  });
});
