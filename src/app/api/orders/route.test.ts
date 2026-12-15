// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRpc = vi.fn();
const mockConsumeRateLimit = vi.fn();
const mockCreateRazorpayOrder = vi.fn();
const mockOrderUpdate = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/payments/razorpay", () => ({
  getRazorpayPublicKeyId: () => "rzp_test_public",
  createRazorpayOrder: (...args: unknown[]) => mockCreateRazorpayOrder(...args),
}));
vi.mock("@/lib/rateLimit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/rateLimit")>(
    "@/lib/rateLimit",
  );
  return {
    ...actual,
    consumeOrderRateLimit: (...args: unknown[]) =>
      mockConsumeRateLimit(...args),
  };
});
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: () => ({
      update: (payload: unknown) => ({
        eq: async () => {
          mockOrderUpdate(payload);
          return { error: null };
        },
      }),
    }),
  }),
}));

import { POST } from "./route";

const VALID_PAYLOAD = {
  type: "dine_in",
  tableNumber: 1,
  paymentMethod: "cash",
  customerName: "Aarav",
  customerPhone: "9876543210",
  items: [
    {
      menuItemId: "11111111-1111-4111-8111-111111111111",
      quantity: 2,
    },
  ],
  website: "",
};

describe("POST /api/orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConsumeRateLimit.mockResolvedValue({
      allowed: true,
      remaining: 29,
      retryAfterSeconds: 600,
    });
  });

  it("returns fake 201 without DB write when honeypot is filled", async () => {
    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({ ...VALID_PAYLOAD, website: "https://bot.example" }),
      }),
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.orderNumber).toBe(1);
    expect(mockConsumeRateLimit).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid phone or pickup cash request", async () => {
    const badPhone = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({ ...VALID_PAYLOAD, customerPhone: "12345" }),
      }),
    );
    expect(badPhone.status).toBe(400);

    const pickupCash = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          ...VALID_PAYLOAD,
          type: "pickup",
          tableNumber: null,
          paymentMethod: "cash",
        }),
      }),
    );
    expect(pickupCash.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 429 when rate limit is exceeded", async () => {
    mockConsumeRateLimit.mockResolvedValue({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 420,
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify(VALID_PAYLOAD),
      }),
    );

    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("420");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("maps ITEMS_UNAVAILABLE and CAFE_PAUSED RPC errors to 409", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "P0001", message: "ITEMS_UNAVAILABLE: Peri Peri Fries" },
    });

    const unavail = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify(VALID_PAYLOAD),
      }),
    );
    expect(unavail.status).toBe(409);
    expect((await unavail.json()).error).toContain("Peri Peri Fries");

    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "P0001", message: "CAFE_PAUSED" },
    });

    const paused = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify(VALID_PAYLOAD),
      }),
    );
    expect(paused.status).toBe(409);
  });

  it("creates a cash dine-in order and returns 201 without customer phone", async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          id: "order-uuid-1",
          token: "tok_123456789012345678901234567890123456",
          order_number: 7,
          total_paise: 19800,
        },
      ],
      error: null,
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify(VALID_PAYLOAD),
      }),
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toEqual({
      id: "order-uuid-1",
      token: "tok_123456789012345678901234567890123456",
      orderNumber: 7,
      totalPaise: 19800,
      status: "placed",
    });
    expect(JSON.stringify(body)).not.toContain("9876543210");
  });

  it("creates Razorpay order for online payment and returns checkout details", async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          id: "order-uuid-online",
          token: "tok_online_12345678901234567890123456",
          order_number: 8,
          total_paise: 9900,
        },
      ],
      error: null,
    });
    mockCreateRazorpayOrder.mockResolvedValue({
      id: "order_rzp_8",
      amount: 9900,
      currency: "INR",
      receipt: "order-uuid-online",
      status: "created",
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          ...VALID_PAYLOAD,
          type: "pickup",
          tableNumber: null,
          paymentMethod: "online",
        }),
      }),
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe("pending_payment");
    expect(body.razorpay).toEqual({
      keyId: "rzp_test_public",
      orderId: "order_rzp_8",
      amountPaise: 9900,
      currency: "INR",
      timeoutSeconds: 900,
    });
    expect(mockOrderUpdate).toHaveBeenCalledWith({
      razorpay_order_id: "order_rzp_8",
    });
  });

  it("cancels pending order and returns 502 if Razorpay order creation fails", async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          id: "order-uuid-fail",
          token: "tok_fail_1234567890123456789012345678",
          order_number: 9,
          total_paise: 9900,
        },
      ],
      error: null,
    });
    mockCreateRazorpayOrder.mockRejectedValue(new Error("Razorpay down"));

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          ...VALID_PAYLOAD,
          type: "pickup",
          tableNumber: null,
          paymentMethod: "online",
        }),
      }),
    );

    expect(res.status).toBe(502);
    expect(mockOrderUpdate).toHaveBeenCalledWith({ status: "cancelled" });
  });
});
