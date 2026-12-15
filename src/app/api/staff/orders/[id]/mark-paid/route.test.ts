// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const TOKEN = "t".repeat(43);

const mockRequireApiRole = vi.fn();
const mockBroadcastOrderUpdate = vi.fn();
const mockComputeWait = vi.fn();
let mockExistingOrder: Record<string, unknown> | null = null;
let mockUpdatedOrder: Record<string, unknown> | null = null;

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
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: mockExistingOrder, error: null }),
        }),
      }),
      update: () => ({
        eq: () => ({
          eq: () => ({
            eq: () => ({
              select: () => ({
                maybeSingle: async () => ({
                  data: mockUpdatedOrder,
                  error: null,
                }),
              }),
            }),
          }),
        }),
      }),
    }),
  }),
}));

import { POST } from "./route";

describe("POST /api/staff/orders/[id]/mark-paid", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiRole.mockResolvedValue({
      ok: true,
      session: { userId: "staff-1", email: "s@cafe.in", role: "staff" },
    });
    mockBroadcastOrderUpdate.mockResolvedValue(undefined);
    mockComputeWait.mockResolvedValue(10);
    mockExistingOrder = {
      id: ORDER_ID,
      token: TOKEN,
      status: "placed",
      payment_method: "cash",
      payment_status: "unpaid",
      created_at: "2026-12-15T07:00:00.000Z",
    };
    mockUpdatedOrder = {
      id: ORDER_ID,
      token: TOKEN,
      status: "placed",
      payment_status: "paid",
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

    const res = await POST(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/mark-paid`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(res.status).toBe(401);
  });

  it("returns 409 for online orders or cancelled orders", async () => {
    mockExistingOrder!.payment_method = "online";
    const onlineRes = await POST(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/mark-paid`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(onlineRes.status).toBe(409);

    mockExistingOrder!.payment_method = "cash";
    mockExistingOrder!.status = "cancelled";
    const cancelledRes = await POST(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/mark-paid`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(cancelledRes.status).toBe(409);
  });

  it("is idempotent when cash order is already paid", async () => {
    mockExistingOrder!.payment_status = "paid";
    const res = await POST(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/mark-paid`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      order: { id: ORDER_ID, status: "placed", payment_status: "paid" },
    });
    expect(mockBroadcastOrderUpdate).not.toHaveBeenCalled();
  });

  it("marks unpaid cash order as paid and broadcasts to order channel", async () => {
    const res = await POST(
      new Request(`http://localhost/api/staff/orders/${ORDER_ID}/mark-paid`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ORDER_ID }) },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      order: { id: ORDER_ID, status: "placed", payment_status: "paid" },
    });
    expect(mockBroadcastOrderUpdate).toHaveBeenCalledWith(TOKEN, {
      status: "placed",
      estimatedMinutes: 10,
    });
  });
});
