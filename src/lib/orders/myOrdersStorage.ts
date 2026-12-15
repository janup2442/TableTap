import { useSyncExternalStore } from "react";

export const MY_ORDERS_KEY = "tabletap:my-orders";
export const MAX_MY_ORDERS = 20;

const MY_ORDERS_EVENT = "tabletap:my-orders-changed";

export type StoredOrderRef = {
  token: string;
  orderNumber: number;
  type: "dine_in" | "pickup";
  tableNumber: number | null;
  totalPaise: number;
  savedAt: string;
};

const EMPTY_ORDERS: StoredOrderRef[] = [];

/** Parses serialized order references from localStorage safely. */
export function parseMyOrders(raw: string | null): StoredOrderRef[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: StoredOrderRef[] = [];
    for (const entry of parsed) {
      if (
        entry &&
        typeof entry === "object" &&
        typeof entry.token === "string" &&
        entry.token.length >= 16 &&
        typeof entry.orderNumber === "number" &&
        (entry.type === "dine_in" || entry.type === "pickup") &&
        typeof entry.totalPaise === "number" &&
        typeof entry.savedAt === "string"
      ) {
        valid.push({
          token: entry.token,
          orderNumber: entry.orderNumber,
          type: entry.type,
          tableNumber:
            typeof entry.tableNumber === "number" ? entry.tableNumber : null,
          totalPaise: entry.totalPaise,
          savedAt: entry.savedAt,
        });
      }
    }
    return valid.slice(0, MAX_MY_ORDERS);
  } catch {
    return [];
  }
}

/** Inserts or promotes an order reference to the top of the list (newest first). */
export function prependMyOrder(
  list: StoredOrderRef[],
  next: StoredOrderRef,
): StoredOrderRef[] {
  const deduped = list.filter((item) => item.token !== next.token);
  return [next, ...deduped].slice(0, MAX_MY_ORDERS);
}

export function readMyOrdersFromStorage(): StoredOrderRef[] {
  if (typeof window === "undefined") return EMPTY_ORDERS;
  try {
    return parseMyOrders(window.localStorage.getItem(MY_ORDERS_KEY));
  } catch {
    return EMPTY_ORDERS;
  }
}

export function saveMyOrderToStorage(ref: StoredOrderRef): StoredOrderRef[] {
  if (typeof window === "undefined") return EMPTY_ORDERS;
  const next = prependMyOrder(readMyOrdersFromStorage(), ref);
  try {
    window.localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(MY_ORDERS_EVENT));
  } catch {
    // Ignore storage quota / private-browsing failures.
  }
  return next;
}

let cachedRaw: string | null | undefined;
let cachedList: StoredOrderRef[] = EMPTY_ORDERS;

function getClientSnapshot(): StoredOrderRef[] {
  if (typeof window === "undefined") return EMPTY_ORDERS;
  try {
    const raw = window.localStorage.getItem(MY_ORDERS_KEY);
    if (raw === cachedRaw) return cachedList;
    cachedRaw = raw;
    cachedList = parseMyOrders(raw);
    return cachedList;
  } catch {
    return EMPTY_ORDERS;
  }
}

function getServerSnapshot(): StoredOrderRef[] {
  return EMPTY_ORDERS;
}

function subscribeMyOrders(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (!e.key || e.key === MY_ORDERS_KEY) onStoreChange();
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(MY_ORDERS_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(MY_ORDERS_EVENT, handleCustom);
  };
}

/** Subscribes a client component to the browser's saved order list. */
export function useMyOrders(): StoredOrderRef[] {
  return useSyncExternalStore(
    subscribeMyOrders,
    getClientSnapshot,
    getServerSnapshot,
  );
}
