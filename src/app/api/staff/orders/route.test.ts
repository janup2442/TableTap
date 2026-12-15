// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mockRequireApiRole = vi.fn();
const mockLoadStaffOrders = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  requireApiRole: (...args: unknown[]) => mockRequireApiRole(...args),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({})),
}));
vi.mock("@/lib/orders/staffOrders", () => ({
  loadStaffOrders: (...args: unknown[]) => mockLoadStaffOrders(...args),
}));

import { GET } from "./route";

describe("GET /api/staff/orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      ),
    });
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("returns queue orders with no-store cache control", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: true,
      session: { userId: "staff-1", email: "s@cafe.in", role: "staff" },
    });
    mockLoadStaffOrders.mockResolvedValue({
      ok: true,
      orders: [{ id: "ord-1", order_number: 1, status: "placed" }],
    });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      orders: [{ id: "ord-1", order_number: 1, status: "placed" }],
    });
  });
});
