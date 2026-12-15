export const MAX_ITEM_QUANTITY = 20;

export type OrderMode =
  | { type: "pickup" }
  | { type: "dine_in"; tableNumber: number };

export type CartItem = {
  menuItemId: string;
  name: string;
  pricePaise: number;
  isVeg: boolean;
  quantity: number;
};

/** Returns the localStorage key isolated by order mode (pickup vs table N). */
export function cartStorageKey(mode: OrderMode): string {
  return mode.type === "pickup"
    ? "tabletap:cart:pickup"
    : `tabletap:cart:table:${mode.tableNumber}`;
}

export function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 0;
  return Math.max(0, Math.min(MAX_ITEM_QUANTITY, Math.trunc(quantity)));
}

export function setCartItemQuantity(
  cart: readonly CartItem[],
  item: Omit<CartItem, "quantity">,
  quantity: number,
): CartItem[] {
  const nextQty = clampQuantity(quantity);
  const index = cart.findIndex((c) => c.menuItemId === item.menuItemId);

  if (nextQty <= 0) {
    if (index === -1) return [...cart];
    return cart.filter((c) => c.menuItemId !== item.menuItemId);
  }

  if (index === -1) {
    return [...cart, { ...item, quantity: nextQty }];
  }

  return cart.map((c, i) => (i === index ? { ...item, quantity: nextQty } : c));
}

export function cartItemCount(cart: readonly CartItem[]): number {
  return cart.reduce((sum, item) => sum + item.quantity, 0);
}

export function cartTotalPaise(cart: readonly CartItem[]): number {
  return cart.reduce((sum, item) => sum + item.pricePaise * item.quantity, 0);
}

export function parseCartJson(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const items: CartItem[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const e = entry as Record<string, unknown>;
      if (
        typeof e.menuItemId !== "string" ||
        typeof e.name !== "string" ||
        typeof e.pricePaise !== "number" ||
        !Number.isSafeInteger(e.pricePaise) ||
        e.pricePaise < 0 ||
        typeof e.isVeg !== "boolean" ||
        typeof e.quantity !== "number"
      ) {
        continue;
      }
      const quantity = clampQuantity(e.quantity);
      if (quantity <= 0) continue;
      items.push({
        menuItemId: e.menuItemId,
        name: e.name,
        pricePaise: e.pricePaise,
        isVeg: e.isVeg,
        quantity,
      });
    }
    return items;
  } catch {
    return [];
  }
}

/**
 * Syncs stored cart items against live menu rows so deleted or unavailable items
 * are removed and displayed prices match the server.
 */
export function reconcileCartWithMenu(
  cart: readonly CartItem[],
  liveItems: readonly {
    id: string;
    name: string;
    price_paise: number;
    is_veg: boolean;
    available: boolean;
  }[],
): CartItem[] {
  const byId = new Map(liveItems.map((i) => [i.id, i]));
  const next: CartItem[] = [];
  for (const entry of cart) {
    const live = byId.get(entry.menuItemId);
    if (!live || !live.available) continue;
    next.push({
      menuItemId: live.id,
      name: live.name,
      pricePaise: live.price_paise,
      isVeg: live.is_veg,
      quantity: clampQuantity(entry.quantity),
    });
  }
  return next.filter((i) => i.quantity > 0);
}
