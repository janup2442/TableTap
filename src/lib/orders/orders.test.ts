// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  calculateWaitMinutes,
  isTerminalStatus,
} from "@/lib/orders/estimate";
import {
  isOrderExpired,
  PAYMENT_WINDOW_SECONDS,
  paymentSecondsRemaining,
} from "@/lib/orders/expiry";
import {
  MAX_MY_ORDERS,
  parseMyOrders,
  prependMyOrder,
} from "@/lib/orders/myOrdersStorage";
import { generateOrderToken, isValidOrderToken } from "@/lib/orders/token";
import {
  extractClientIp,
  getRateLimitWindowStart,
  hashClientIp,
  ORDER_RATE_WINDOW_MS,
} from "@/lib/rateLimit";
import { createOrderSchema } from "@/lib/validation/orders";

const ITEM_UUID = "11111111-1111-4111-8111-111111111111";

describe("order tokens", () => {
  it("generates 43-char base64url tokens and validates format", () => {
    const a = generateOrderToken();
    const b = generateOrderToken();
    expect(a).toHaveLength(43);
    expect(a).not.toBe(b);
    expect(isValidOrderToken(a)).toBe(true);
    expect(isValidOrderToken("short")).toBe(false);
    expect(isValidOrderToken("bad/char+not_allowed_here_123456789012345")).toBe(
      false,
    );
  });
});

describe("order expiry", () => {
  it("expires only pending_payment orders at or after 15 minutes", () => {
    const base = new Date("2026-12-15T10:00:00.000Z");
    const justBefore = new Date(
      base.getTime() + (PAYMENT_WINDOW_SECONDS - 1) * 1000,
    );
    const exactExpiry = new Date(
      base.getTime() + PAYMENT_WINDOW_SECONDS * 1000,
    );

    expect(
      isOrderExpired(
        { status: "pending_payment", created_at: base.toISOString() },
        justBefore,
      ),
    ).toBe(false);
    expect(
      isOrderExpired(
        { status: "pending_payment", created_at: base.toISOString() },
        exactExpiry,
      ),
    ).toBe(true);
    expect(
      isOrderExpired(
        { status: "placed", created_at: base.toISOString() },
        exactExpiry,
      ),
    ).toBe(false);
    expect(paymentSecondsRemaining(base.toISOString(), justBefore)).toBe(1);
    expect(paymentSecondsRemaining(base.toISOString(), exactExpiry)).toBe(0);
  });
});

describe("wait estimate & terminal state", () => {
  it("computes base + per_order * orders_ahead with a minimum of 1 min", () => {
    expect(calculateWaitMinutes(10, 4, 0)).toBe(10);
    expect(calculateWaitMinutes(10, 4, 3)).toBe(22);
    expect(calculateWaitMinutes(0, 0, 0)).toBe(1);
  });

  it("identifies terminal order statuses", () => {
    expect(isTerminalStatus("completed")).toBe(true);
    expect(isTerminalStatus("rejected")).toBe(true);
    expect(isTerminalStatus("cancelled")).toBe(true);
    expect(isTerminalStatus("ready")).toBe(false);
    expect(isTerminalStatus("placed")).toBe(false);
  });
});

describe("createOrderSchema", () => {
  it("accepts valid cash dine-in and online pickup payloads", () => {
    const dineIn = createOrderSchema.safeParse({
      type: "dine_in",
      tableNumber: 3,
      paymentMethod: "cash",
      customerName: "Aarav",
      customerPhone: "9876543210",
      items: [{ menuItemId: ITEM_UUID, quantity: 2 }],
    });
    expect(dineIn.success).toBe(true);

    const pickup = createOrderSchema.safeParse({
      type: "pickup",
      paymentMethod: "online",
      customerName: "Meera",
      customerPhone: "8123456789",
      items: [{ menuItemId: ITEM_UUID, quantity: 1 }],
    });
    expect(pickup.success).toBe(true);
  });

  it("rejects cash pickup, pickup with table, missing dine-in table, bad phone, or qty > 20", () => {
    expect(
      createOrderSchema.safeParse({
        type: "pickup",
        paymentMethod: "cash",
        customerName: "Aarav",
        customerPhone: "9876543210",
        items: [{ menuItemId: ITEM_UUID, quantity: 1 }],
      }).success,
    ).toBe(false);

    expect(
      createOrderSchema.safeParse({
        type: "pickup",
        tableNumber: 1,
        paymentMethod: "online",
        customerName: "Aarav",
        customerPhone: "9876543210",
        items: [{ menuItemId: ITEM_UUID, quantity: 1 }],
      }).success,
    ).toBe(false);

    expect(
      createOrderSchema.safeParse({
        type: "dine_in",
        paymentMethod: "cash",
        customerName: "Aarav",
        customerPhone: "9876543210",
        items: [{ menuItemId: ITEM_UUID, quantity: 1 }],
      }).success,
    ).toBe(false);

    expect(
      createOrderSchema.safeParse({
        type: "dine_in",
        tableNumber: 1,
        paymentMethod: "cash",
        customerName: "Aarav",
        customerPhone: "1234567890",
        items: [{ menuItemId: ITEM_UUID, quantity: 1 }],
      }).success,
    ).toBe(false);

    expect(
      createOrderSchema.safeParse({
        type: "dine_in",
        tableNumber: 1,
        paymentMethod: "cash",
        customerName: "Aarav",
        customerPhone: "9876543210",
        items: [{ menuItemId: ITEM_UUID, quantity: 21 }],
      }).success,
    ).toBe(false);
  });
});

describe("rate limit & myOrders storage helpers", () => {
  it("buckets timestamps onto 10-minute boundaries and extracts/hashes IPs", () => {
    const t = new Date("2026-12-15T10:17:42.500Z");
    const bucket = getRateLimitWindowStart(t);
    expect(bucket.toISOString()).toBe("2026-12-15T10:10:00.000Z");
    expect(bucket.getTime() % ORDER_RATE_WINDOW_MS).toBe(0);

    const headers = new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" });
    expect(extractClientIp(headers)).toBe("203.0.113.5");
    expect(hashClientIp("203.0.113.5")).toHaveLength(64);
    expect(hashClientIp("203.0.113.5")).not.toContain("203.0.113.5");
  });

  it("parses, dedupes, and caps saved orders in newest-first order", () => {
    expect(parseMyOrders("not-json")).toEqual([]);
    let list = parseMyOrders("[]");
    for (let i = 1; i <= MAX_MY_ORDERS + 3; i += 1) {
      list = prependMyOrder(list, {
        token: `tok-${String(i).padStart(20, "0")}`,
        orderNumber: i,
        type: "dine_in",
        tableNumber: 1,
        totalPaise: 9900,
        savedAt: "2026-12-15T10:00:00.000Z",
      });
    }
    expect(list).toHaveLength(MAX_MY_ORDERS);
    expect(list[0].orderNumber).toBe(MAX_MY_ORDERS + 3);
  });
});
