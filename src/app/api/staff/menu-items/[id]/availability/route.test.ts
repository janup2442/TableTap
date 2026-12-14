// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mockRequireApiRole = vi.fn();
const mockMaybeSingle = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({
  requireApiRole: (...args: unknown[]) => mockRequireApiRole(...args),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: () => ({
      update: () => ({
        eq: () => ({
          select: () => ({
            maybeSingle: mockMaybeSingle,
          }),
        }),
      }),
    }),
  })),
}));

import { PATCH } from "./route";

const VALID_ID = "22222222-2222-4222-8222-222222222222";

describe("PATCH /api/staff/menu-items/[id]/availability", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    });
    const res = await PATCH(
      new Request(`http://localhost/api/staff/menu-items/${VALID_ID}/availability`, {
        method: "PATCH",
        body: JSON.stringify({ available: false }),
      }),
      { params: Promise.resolve({ id: VALID_ID }) },
    );
    expect(res.status).toBe(401);
  });

  it("returns 400 for an invalid UUID", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: true,
      session: { userId: "staff-1", email: "s@cafe.in", role: "staff" },
    });
    const res = await PATCH(
      new Request("http://localhost/api/staff/menu-items/bad-id/availability", {
        method: "PATCH",
        body: JSON.stringify({ available: false }),
      }),
      { params: Promise.resolve({ id: "bad-id" }) },
    );
    expect(res.status).toBe(400);
  });

  it("returns 404 when item does not exist", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: true,
      session: { userId: "staff-1", email: "s@cafe.in", role: "staff" },
    });
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });

    const res = await PATCH(
      new Request(`http://localhost/api/staff/menu-items/${VALID_ID}/availability`, {
        method: "PATCH",
        body: JSON.stringify({ available: false }),
      }),
      { params: Promise.resolve({ id: VALID_ID }) },
    );
    expect(res.status).toBe(404);
  });

  it("allows staff to toggle availability", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: true,
      session: { userId: "staff-1", email: "s@cafe.in", role: "staff" },
    });
    mockMaybeSingle.mockResolvedValue({ data: { id: VALID_ID, available: false }, error: null });

    const res = await PATCH(
      new Request(`http://localhost/api/staff/menu-items/${VALID_ID}/availability`, {
        method: "PATCH",
        body: JSON.stringify({ available: false }),
      }),
      { params: Promise.resolve({ id: VALID_ID }) },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: VALID_ID, available: false });
  });
});
