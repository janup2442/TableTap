// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mockRequireApiRole = vi.fn();
const mockUpsertStaffLogin = vi.fn();

vi.mock("@/lib/auth", () => ({
  requireApiRole: (...args: unknown[]) => mockRequireApiRole(...args),
}));

vi.mock("@/lib/auth/staffLogin", () => ({
  createSupabaseStaffLoginDeps: vi.fn(() => ({})),
  upsertStaffLogin: (...args: unknown[]) => mockUpsertStaffLogin(...args),
}));

import { POST } from "./route";

describe("POST /api/owner/staff-login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    });
    const res = await POST(
      new Request("http://localhost/api/owner/staff-login", {
        method: "POST",
        body: JSON.stringify({ email: "s@cafe.in", password: "password123" }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("returns 403 when called by staff", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ error: "Owner access required." }, { status: 403 }),
    });
    const res = await POST(
      new Request("http://localhost/api/owner/staff-login", {
        method: "POST",
        body: JSON.stringify({ email: "s@cafe.in", password: "password123" }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("returns 200 when owner saves staff login", async () => {
    mockRequireApiRole.mockResolvedValue({
      ok: true,
      session: { userId: "owner-1", email: "owner@cafe.in", role: "owner" },
    });
    mockUpsertStaffLogin.mockResolvedValue({
      ok: true,
      email: "staff@cafe.in",
      created: true,
    });
    const res = await POST(
      new Request("http://localhost/api/owner/staff-login", {
        method: "POST",
        body: JSON.stringify({ email: "staff@cafe.in", password: "password123" }),
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, email: "staff@cafe.in", created: true });
  });
});
