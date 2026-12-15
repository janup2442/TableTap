// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  cartItemCount,
  cartStorageKey,
  cartTotalPaise,
  parseCartJson,
  reconcileCartWithMenu,
  setCartItemQuantity,
  type CartItem,
} from "./cart";

const CHAI = {
  menuItemId: "item-1",
  name: "Masala Chai",
  pricePaise: 3000,
  isVeg: true,
};

const PUFF = {
  menuItemId: "item-2",
  name: "Veg Puff",
  pricePaise: 4500,
  isVeg: true,
};

describe("cart logic", () => {
  it("keys localStorage by pickup or table number", () => {
    expect(cartStorageKey({ type: "pickup" })).toBe("tabletap:cart:pickup");
    expect(cartStorageKey({ type: "dine_in", tableNumber: 5 })).toBe(
      "tabletap:cart:table:5",
    );
  });

  it("adds, updates, caps at 20, and removes items", () => {
    let cart: CartItem[] = [];
    cart = setCartItemQuantity(cart, CHAI, 1);
    cart = setCartItemQuantity(cart, PUFF, 2);
    expect(cartItemCount(cart)).toBe(3);
    expect(cartTotalPaise(cart)).toBe(12000);

    cart = setCartItemQuantity(cart, CHAI, 25);
    expect(cart.find((c) => c.menuItemId === "item-1")?.quantity).toBe(20);

    cart = setCartItemQuantity(cart, CHAI, 0);
    expect(cart).toHaveLength(1);
    expect(cartTotalPaise(cart)).toBe(9000);
  });

  it("safely parses stored JSON and drops invalid entries", () => {
    expect(parseCartJson("not-json")).toEqual([]);
    expect(
      parseCartJson(
        JSON.stringify([
          { ...CHAI, quantity: 2 },
          { menuItemId: "bad", pricePaise: -5, quantity: 1 },
        ]),
      ),
    ).toEqual([{ ...CHAI, quantity: 2 }]);
  });

  it("reconciles cart against live menu availability and prices", () => {
    const cart: CartItem[] = [
      { ...CHAI, quantity: 2 },
      { ...PUFF, quantity: 1 },
    ];
    const reconciled = reconcileCartWithMenu(cart, [
      { id: "item-1", name: "Masala Chai", price_paise: 3500, is_veg: true, available: true },
      { id: "item-2", name: "Veg Puff", price_paise: 4500, is_veg: true, available: false },
    ]);
    expect(reconciled).toEqual([
      { menuItemId: "item-1", name: "Masala Chai", pricePaise: 3500, isVeg: true, quantity: 2 },
    ]);
  });
});
