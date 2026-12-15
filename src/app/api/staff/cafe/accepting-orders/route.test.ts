// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mockRequireApiRole = vi.fn();
const mockUpdateEq = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  requireApiRole: (...args: unknown[]) => mockRequireApiRole(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: () => ({
      select: () => ({
        limit: () => ({
          maybeSingle: async () => ({ data: { id: "cafe-1" }, error: null }),
        }),
      }),
      update: () => ({
        eq: mockUpdateEq,
      }),
    }),
  })),
}));

import { PATCH } from "./route";

describe("PATCH /api/staff/cafe/accepting-orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    });
    const res = await PATCH(
      new Request("http://localhost/api/staff/cafe/accepting-orders", {
        method: "PATCH",
        body: JSON.stringify({ acceptingOrders: false }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("returns 400 on invalid payload", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: true,
      session: { userId: "staff-1", email: "s@cafe.in", role: "staff" },
    });
    const res = await PATCH(
      new Request("http://localhost/api/staff/cafe/accepting-orders", {
        method: "PATCH",
        body: JSON.stringify({ acceptingOrders: "nope" }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("allows staff to pause accepting_orders", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: true,
      session: { userId: "staff-1", email: "s@cafe.in", role: "staff" },
    });
    mockUpdateEq.mockResolvedValue({ error: null });

    const res = await PATCH(
      new Request("http://localhost/api/staff/cafe/accepting-orders", {
        method: "PATCH",
        body: JSON.stringify({ acceptingOrders: false }),
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ acceptingOrders: false });
  });
});
