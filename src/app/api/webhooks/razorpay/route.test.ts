// @vitest-environment node
import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const WEBHOOK_SECRET = "whsec_test_secret";
const TOKEN = "w".repeat(43);

const mockCreateRazorpayRefund = vi.fn();
const mockBroadcastOrderUpdate = vi.fn();
const mockComputeWait = vi.fn();
const mockRpc = vi.fn();

let mockDuplicateEvent = false;
let mockOrderRow: Record<string, unknown> | null = null;
const mockOrderUpdates: unknown[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/lib/payments/razorpay", () => ({
  getRazorpayWebhookSecret: () => WEBHOOK_SECRET,
  createRazorpayRefund: (...args: unknown[]) => mockCreateRazorpayRefund(...args),
}));
vi.mock("@/lib/realtime/broadcast", () => ({
  broadcastOrderUpdate: (...args: unknown[]) => mockBroadcastOrderUpdate(...args),
}));
vi.mock("@/lib/orders/estimateServer", () => ({
  computeLiveEstimatedMinutes: (...args: unknown[]) => mockComputeWait(...args),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "payment_events") {
        return {
          insert: async () =>
            mockDuplicateEvent
              ? { error: { code: "23505", message: "duplicate key" } }
              : { error: null },
          delete: () => ({ eq: async () => ({ error: null }) }),
        };
      }
      if (table === "orders") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockOrderRow, error: null }),
            }),
          }),
          update: (payload: unknown) => {
            mockOrderUpdates.push(payload);
            return {
              eq: () => ({
                eq: async () => ({ error: null }),
                then: (resolve: (v: unknown) => void) =>
                  resolve({ error: null }),
              }),
            };
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
    rpc: (...args: unknown[]) => mockRpc(...args),
  }),
}));

import { POST } from "./route";

function signRaw(raw: string): string {
  return crypto
    .createHmac("sha256", WEBHOOK_SECRET)
    .update(raw, "utf8")
    .digest("hex");
}

describe("POST /api/webhooks/razorpay", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDuplicateEvent = false;
    mockOrderUpdates.length = 0;
    mockComputeWait.mockResolvedValue(8);
    mockCreateRazorpayRefund.mockResolvedValue({
      id: "rfnd_late_1",
      status: "processed",
    });
    mockOrderRow = {
      id: "ord-1",
      token: TOKEN,
      status: "pending_payment",
      payment_method: "online",
      payment_status: "unpaid",
      razorpay_order_id: "order_rzp_1",
      razorpay_payment_id: null,
      refund_id: null,
      total_paise: 9900,
      created_at: new Date().toISOString(),
    };
  });

  it("returns 400 and changes nothing when signature is invalid", async () => {
    const rawBody = JSON.stringify({ event: "payment.captured" });
    const res = await POST(
      new Request("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "x-razorpay-signature": "invalid",
          "x-razorpay-event-id": "evt_1",
        },
        body: rawBody,
      }),
    );
    expect(res.status).toBe(400);
    expect(mockOrderUpdates).toHaveLength(0);
  });

  it("skips duplicate event IDs idempotently", async () => {
    mockDuplicateEvent = true;
    const rawBody = JSON.stringify({ event: "payment.captured" });
    const res = await POST(
      new Request("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "x-razorpay-signature": signRaw(rawBody),
          "x-razorpay-event-id": "evt_dup",
        },
        body: rawBody,
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, duplicate: true });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("handles payment.captured and places valid pending_payment order", async () => {
    mockRpc.mockResolvedValue({
      data: [{ id: "ord-1", created_at: mockOrderRow!.created_at }],
      error: null,
    });
    const rawBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: { id: "pay_1", order_id: "order_rzp_1" },
        },
      },
    });
    const res = await POST(
      new Request("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "x-razorpay-signature": signRaw(rawBody),
          "x-razorpay-event-id": "evt_cap_1",
        },
        body: rawBody,
      }),
    );

    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith("set_order_status", {
      p_order_id: "ord-1",
      p_from_status: ["pending_payment"],
      p_to_status: "placed",
    });
    expect(mockBroadcastOrderUpdate).toHaveBeenCalledWith(TOKEN, {
      status: "placed",
      estimatedMinutes: 8,
    });
  });

  it("refunds late payment.captured on expired order without moving to placed", async () => {
    mockOrderRow!.created_at = new Date(
      Date.now() - 20 * 60 * 1000,
    ).toISOString();

    const rawBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: { id: "pay_late", order_id: "order_rzp_1" },
        },
      },
    });
    const res = await POST(
      new Request("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "x-razorpay-signature": signRaw(rawBody),
          "x-razorpay-event-id": "evt_late_1",
        },
        body: rawBody,
      }),
    );

    expect(res.status).toBe(200);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockCreateRazorpayRefund).toHaveBeenCalledWith({
      paymentId: "pay_late",
      notes: { order_id: "ord-1", reason: "late_capture_after_expiry" },
    });
  });

  it("marks refund_pending order as refunded on refund.processed", async () => {
    mockOrderRow!.status = "rejected";
    mockOrderRow!.payment_status = "refund_pending";
    const rawBody = JSON.stringify({
      event: "refund.processed",
      payload: {
        refund: {
          entity: { id: "rfnd_99", payment_id: "pay_99" },
        },
      },
    });
    const res = await POST(
      new Request("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "x-razorpay-signature": signRaw(rawBody),
          "x-razorpay-event-id": "evt_rfnd_1",
        },
        body: rawBody,
      }),
    );

    expect(res.status).toBe(200);
    expect(mockOrderUpdates).toContainEqual({
      payment_status: "refunded",
      refund_id: "rfnd_99",
    });
  });
});
