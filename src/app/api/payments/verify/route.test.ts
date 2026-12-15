// @vitest-environment node
import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const TOKEN = "t".repeat(43);
const KEY_SECRET = "test_key_secret";

const mockCreateRazorpayRefund = vi.fn();
const mockBroadcastOrderUpdate = vi.fn();
const mockComputeWait = vi.fn();
const mockRpc = vi.fn();
const mockUpdateCalls: unknown[] = [];
let mockOrderRow: Record<string, unknown> | null = null;

vi.mock("server-only", () => ({}));
vi.mock("@/lib/payments/razorpay", () => ({
  getRazorpayKeySecret: () => KEY_SECRET,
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
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: mockOrderRow, error: null }),
        }),
      }),
      update: (payload: unknown) => {
        mockUpdateCalls.push(payload);
        return {
          eq: () => ({
            eq: async () => ({ error: null }),
            then: (resolve: (v: unknown) => void) => resolve({ error: null }),
          }),
        };
      },
    }),
    rpc: (...args: unknown[]) => mockRpc(...args),
  }),
}));

import { POST } from "./route";

function sign(orderId: string, paymentId: string): string {
  return crypto
    .createHmac("sha256", KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

describe("POST /api/payments/verify", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateCalls.length = 0;
    mockComputeWait.mockResolvedValue(12);
    mockCreateRazorpayRefund.mockResolvedValue({ id: "rfnd_123", status: "processed" });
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

  it("returns 400 and modifies nothing on invalid signature", async () => {
    const res = await POST(
      new Request("http://localhost/api/payments/verify", {
        method: "POST",
        body: JSON.stringify({
          token: TOKEN,
          razorpay_order_id: "order_rzp_1",
          razorpay_payment_id: "pay_1",
          razorpay_signature: "bad_signature",
        }),
      }),
    );

    expect(res.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockUpdateCalls).toHaveLength(0);
  });

  it("marks order paid + placed on valid signature and broadcasts", async () => {
    mockRpc.mockResolvedValue({
      data: [{ id: "ord-1", created_at: mockOrderRow!.created_at }],
      error: null,
    });

    const res = await POST(
      new Request("http://localhost/api/payments/verify", {
        method: "POST",
        body: JSON.stringify({
          token: TOKEN,
          razorpay_order_id: "order_rzp_1",
          razorpay_payment_id: "pay_1",
          razorpay_signature: sign("order_rzp_1", "pay_1"),
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "placed", paymentStatus: "paid" });
    expect(mockRpc).toHaveBeenCalledWith("set_order_status", {
      p_order_id: "ord-1",
      p_from_status: ["pending_payment"],
      p_to_status: "placed",
    });
    expect(mockBroadcastOrderUpdate).toHaveBeenCalledWith(TOKEN, {
      status: "placed",
      estimatedMinutes: 12,
    });
  });

  it("is idempotent when webhook already settled payment", async () => {
    mockOrderRow!.status = "placed";
    mockOrderRow!.payment_status = "paid";
    mockOrderRow!.razorpay_payment_id = "pay_1";

    const res = await POST(
      new Request("http://localhost/api/payments/verify", {
        method: "POST",
        body: JSON.stringify({
          token: TOKEN,
          razorpay_order_id: "order_rzp_1",
          razorpay_payment_id: "pay_1",
          razorpay_signature: sign("order_rzp_1", "pay_1"),
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "placed", paymentStatus: "paid" });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("refunds late payment and rejects with 409 after 15-minute expiry", async () => {
    mockOrderRow!.created_at = new Date(
      Date.now() - 16 * 60 * 1000,
    ).toISOString();

    const res = await POST(
      new Request("http://localhost/api/payments/verify", {
        method: "POST",
        body: JSON.stringify({
          token: TOKEN,
          razorpay_order_id: "order_rzp_1",
          razorpay_payment_id: "pay_late",
          razorpay_signature: sign("order_rzp_1", "pay_late"),
        }),
      }),
    );

    expect(res.status).toBe(409);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockCreateRazorpayRefund).toHaveBeenCalledWith({
      paymentId: "pay_late",
      notes: { order_id: "ord-1", reason: "late_capture_after_expiry" },
    });
  });
});
