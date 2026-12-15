"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  cartStorageKey,
  parseCartJson,
  reconcileCartWithMenu,
  setCartItemQuantity,
  type CartItem,
  type OrderMode,
} from "./cart";

const CART_EVENT = "tabletap-cart-updated";

function subscribeCart(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(CART_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(CART_EVENT, handler);
  };
}

function writeCartStorage(key: string, items: readonly CartItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new Event(CART_EVENT));
  } catch {
    // Ignore storage quota / private mode write errors cleanly.
  }
}

/**
 * Mode-scoped cart stored in localStorage (`pickup` or `table:<n>`),
 * backed by `useSyncExternalStore` so SSR and client hydration always match.
 */
export function useCart(
  mode: OrderMode,
  liveItems: readonly {
    id: string;
    name: string;
    price_paise: number;
    is_veg: boolean;
    available: boolean;
  }[],
) {
  const key = cartStorageKey(mode);

  const rawJson = useSyncExternalStore(
    subscribeCart,
    () => {
      if (typeof window === "undefined") return "[]";
      try {
        return window.localStorage.getItem(key) ?? "[]";
      } catch {
        return "[]";
      }
    },
    () => "[]",
  );

  const items = useMemo(
    () => reconcileCartWithMenu(parseCartJson(rawJson), liveItems),
    [rawJson, liveItems],
  );

  const setQuantity = useCallback(
    (item: Omit<CartItem, "quantity">, quantity: number) => {
      const current = reconcileCartWithMenu(
        parseCartJson(
          typeof window !== "undefined" ? window.localStorage.getItem(key) : null,
        ),
        liveItems,
      );
      const next = setCartItemQuantity(current, item, quantity);
      writeCartStorage(key, next);
    },
    [key, liveItems],
  );

  const clearCart = useCallback(() => {
    writeCartStorage(key, []);
  }, [key]);

  return { items, setQuantity, clearCart };
}
