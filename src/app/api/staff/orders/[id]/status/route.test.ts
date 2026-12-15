// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const TOKEN = "t".repeat(43);

const mockRequireApiRole = vi.fn();
const mockBroadcastOrderUpdate = vi.fn();
const mockComputeWait = vi.fn();
const mockInitiateRefund = vi.fn();
const mockRpc = vi.fn();
let mockExistingOrder: Record<string, unknown> | null = null;

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  requireApiRole: (...args: unknown[]) => mockRequireApiRole(...args),
}));
vi.mock("@/lib/realtime/broadcast", () => ({
  broadcastOrderUpdate: (...args: unknown[]) => mockBroadcastOrderUpdate(...args),
}));
vi.mock("@/lib/orders/estimateServer", () => ({
  computeLiveEstimatedMinutes: (...args: unknown[]) => mockComputeWait(...args),
}));
vi.mock("@/lib/orders/paymentSettlement", () => ({
  initiateOrderRefund: (...args: unknown[]) => mockInitiateRefund(...args),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: mockExistingOrder, error: null }),
        }),
      }),
    }),
    rpc: (...args: unknown[]) => mockRpc(...args),
  }),
}));

import { PATCH } from "./route";

describe("PATCH /api/staff/orders/[id]/status", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiRole.mockResolvedValue({
      ok: true,
      session: { userId: "staff-1", email: "s@cafe.in", role: "staff" },
    });
    mockBroadcastOrderUpdate.mockResolvedValue(undefined);
    mockComputeWait.mockResolvedValue(12);
    mockExistingOrder = {
      id: ORDER_ID,
      token: TOKEN,
      status: "placed",
      payment_method: "cash",
      payment_status: "unpaid",
      reject_reason: null,
      ready_at: null,
      completed_at: null,
      created_at: "2026-12-15T07:00:00.000Z",
    };
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      ),
    });

    const res = await PATCH(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/status`, {
        method: "PATCH",
        body: JSON.stringify({ toStatus: "accepted" }),
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(res.status).toBe(401);
  });

  it("returns 400 when rejecting without a reason", async () => {
    const res = await PATCH(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/status`, {
        method: "PATCH",
        body: JSON.stringify({ toStatus: "rejected", rejectReason: "" }),
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(res.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 409 for invalid state machine transitions", async () => {
    mockExistingOrder!.status = "completed";
    const res = await PATCH(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/status`, {
        method: "PATCH",
        body: JSON.stringify({ toStatus: "ready" }),
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(res.status).toBe(409);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockBroadcastOrderUpdate).not.toHaveBeenCalled();
  });

  it("returns 200 idempotently when already in target status", async () => {
    mockExistingOrder!.status = "accepted";
    const res = await PATCH(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/status`, {
        method: "PATCH",
        body: JSON.stringify({ toStatus: "accepted" }),
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(res.status).toBe(200);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockBroadcastOrderUpdate).not.toHaveBeenCalled();
  });

  it("calls set_order_status and broadcasts on placed -> ready shortcut", async () => {
    mockComputeWait.mockResolvedValue(null);
    mockRpc.mockResolvedValue({
      data: [
        {
          id: ORDER_ID,
          token: TOKEN,
          status: "ready",
          payment_status: "unpaid",
          reject_reason: null,
          ready_at: "2026-12-15T07:10:00.000Z",
          completed_at: null,
          created_at: "2026-12-15T07:00:00.000Z",
        },
      ],
      error: null,
    });

    const res = await PATCH(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/status`, {
        method: "PATCH",
        body: JSON.stringify({ toStatus: "ready" }),
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );

    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith("set_order_status", {
      p_order_id: ORDER_ID,
      p_from_status: ["placed", "accepted", "preparing"],
      p_to_status: "ready",
    });
    expect(mockBroadcastOrderUpdate).toHaveBeenCalledWith(TOKEN, {
      status: "ready",
      estimatedMinutes: null,
    });
  });

  it("initiates Razorpay refund when rejecting a paid online order", async () => {
    mockExistingOrder!.payment_method = "online";
    mockExistingOrder!.payment_status = "paid";
    mockComputeWait.mockResolvedValue(null);
    mockInitiateRefund.mockResolvedValue({
      ok: true,
      paymentStatus: "refund_pending",
      refundId: "rfnd_reject_1",
    });
    mockRpc.mockResolvedValue({
      data: [
        {
          id: ORDER_ID,
          token: TOKEN,
          status: "rejected",
          payment_method: "online",
          payment_status: "paid",
          razorpay_payment_id: "pay_123",
          refund_id: null,
          reject_reason: "Closed early",
          total_paise: 9900,
          ready_at: null,
          completed_at: null,
          created_at: "2026-12-15T07:00:00.000Z",
        },
      ],
      error: null,
    });

    const res = await PATCH(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          toStatus: "rejected",
          rejectReason: "Closed early",
        }),
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );

    expect(res.status).toBe(200);
    expect(mockInitiateRefund).toHaveBeenCalledTimes(1);
    const body = await res.json();
    expect(body.order.payment_status).toBe("refund_pending");
    expect(body.order.refund_id).toBe("rfnd_reject_1");
  });
});
