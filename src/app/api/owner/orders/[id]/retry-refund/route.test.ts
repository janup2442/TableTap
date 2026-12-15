// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const ORDER_ID = "22222222-2222-4222-8222-222222222222";
const mockRequireApiRole = vi.fn();
const mockInitiateRefund = vi.fn();
let mockOrderRow: Record<string, unknown> | null = null;

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  requireApiRole: (...args: unknown[]) => mockRequireApiRole(...args),
}));
vi.mock("@/lib/orders/paymentSettlement", () => ({
  initiateOrderRefund: (...args: unknown[]) => mockInitiateRefund(...args),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: mockOrderRow, error: null }),
        }),
      }),
    }),
  }),
}));

import { POST } from "./route";

describe("POST /api/owner/orders/[id]/retry-refund", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiRole.mockResolvedValue({
      ok: true,
      session: { userId: "owner-1", email: "o@cafe.in", role: "owner" },
    });
    mockOrderRow = {
      id: ORDER_ID,
      token: "o".repeat(43),
      status: "rejected",
      payment_method: "online",
      payment_status: "refund_pending",
      razorpay_payment_id: "pay_failed_rfnd",
      refund_id: null,
      total_paise: 9900,
    };
  });

  it("rejects staff and unauthenticated requests", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ error: "Forbidden." }, { status: 403 }),
    });

    const res = await POST(
      new Request(`http://localhost/api/owner/orders/${ORDER_ID}/retry-refund`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(res.status).toBe(403);
    expect(mockRequireApiRole).toHaveBeenCalledWith(["owner"]);
  });

  it("retries refund and returns 200 on success", async () => {
    mockInitiateRefund.mockResolvedValue({
      ok: true,
      paymentStatus: "refund_pending",
      refundId: "rfnd_retry_1",
    });

    const res = await POST(
      new Request(`http://localhost/api/owner/orders/${ORDER_ID}/retry-refund`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      order: {
        id: ORDER_ID,
        payment_status: "refund_pending",
        refund_id: "rfnd_retry_1",
      },
    });
  });

  it("returns 502 when retry fails so owner can try again", async () => {
    mockInitiateRefund.mockResolvedValue({
      ok: false,
      paymentStatus: "refund_pending",
      refundId: null,
    });

    const res = await POST(
      new Request(`http://localhost/api/owner/orders/${ORDER_ID}/retry-refund`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(res.status).toBe(502);
  });
});
