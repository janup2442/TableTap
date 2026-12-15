// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const TOKEN = "r".repeat(43);
let mockOrderRow: Record<string, unknown> | null = null;
const mockCreateRazorpayOrder = vi.fn();
const mockBroadcast = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/payments/razorpay", () => ({
  getRazorpayPublicKeyId: () => "rzp_test_key",
  createRazorpayOrder: (...args: unknown[]) => mockCreateRazorpayOrder(...args),
}));
vi.mock("@/lib/realtime/broadcast", () => ({
  broadcastOrderUpdate: (...args: unknown[]) => mockBroadcast(...args),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: mockOrderRow, error: null }),
        }),
      }),
      update: () => ({
        eq: () => ({
          eq: async () => ({ error: null }),
          then: (resolve: (v: unknown) => void) => resolve({ error: null }),
        }),
      }),
    }),
  }),
}));

import { POST } from "./route";

describe("POST /api/orders/[token]/retry-payment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOrderRow = {
      id: "ord-1",
      token: TOKEN,
      order_number: 3,
      type: "pickup",
      status: "pending_payment",
      payment_method: "online",
      payment_status: "unpaid",
      razorpay_order_id: "order_rzp_existing",
      total_paise: 9900,
      created_at: new Date(Date.now() - 120 * 1000).toISOString(),
    };
  });

  it("reopens payment with remaining timeout while within 15 minutes", async () => {
    const res = await POST(
      new Request(`http://localhost/api/orders/${TOKEN}/retry-payment`, {
        method: "POST",
      }),
      { params: Promise.resolve({ token: TOKEN }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.razorpay.orderId).toBe("order_rzp_existing");
    expect(body.razorpay.timeoutSeconds).toBeLessThanOrEqual(780);
    expect(body.razorpay.timeoutSeconds).toBeGreaterThan(770);
  });

  it("rejects with 409 and cancels order after 15 minutes", async () => {
    mockOrderRow!.created_at = new Date(
      Date.now() - 16 * 60 * 1000,
    ).toISOString();

    const res = await POST(
      new Request(`http://localhost/api/orders/${TOKEN}/retry-payment`, {
        method: "POST",
      }),
      { params: Promise.resolve({ token: TOKEN }) },
    );

    expect(res.status).toBe(409);
    expect(mockBroadcast).toHaveBeenCalledWith(TOKEN, {
      status: "cancelled",
      estimatedMinutes: null,
    });
  });

  it("rejects with 409 when order is already placed", async () => {
    mockOrderRow!.status = "placed";
    const res = await POST(
      new Request(`http://localhost/api/orders/${TOKEN}/retry-payment`, {
        method: "POST",
      }),
      { params: Promise.resolve({ token: TOKEN }) },
    );
    expect(res.status).toBe(409);
  });
});
