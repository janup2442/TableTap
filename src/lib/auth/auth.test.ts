// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { checkRoleAccess, parseRole, sanitizeNextPath, type AuthSession } from "./roles";
import { runOwnerSetup, type SetupDeps } from "./setup";
import { upsertStaffLogin, type StaffLoginDeps } from "./staffLogin";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));
vi.mock("@/lib/images/upload", () => ({
  validateImageFile: vi.fn(() => null),
  uploadMenuImage: vi.fn(async () => "cafe/logo-1.webp"),
  removeMenuImage: vi.fn(async () => {}),
}));

describe("auth roles and guards", () => {
  it("parses only owner and staff roles from app_metadata", () => {
    expect(parseRole({ app_metadata: { role: "owner" } })).toBe("owner");
    expect(parseRole({ app_metadata: { role: "staff" } })).toBe("staff");
    expect(parseRole({ app_metadata: { role: "admin" } })).toBeNull();
    expect(parseRole(null)).toBeNull();
  });

  it("returns 401 when session is null and 403 when role is not allowed", () => {
    expect(checkRoleAccess(null, ["owner"])).toEqual({
      ok: false,
      status: 401,
      error: "Authentication required.",
    });

    const staff: AuthSession = { userId: "u1", email: "s@c.in", role: "staff" };
    expect(checkRoleAccess(staff, ["owner"])).toEqual({
      ok: false,
      status: 403,
      error: "Owner access required.",
    });
    expect(checkRoleAccess(staff, ["owner", "staff"])).toEqual({
      ok: true,
      session: staff,
    });
  });

  it("sanitizes next redirect paths against open redirects", () => {
    expect(sanitizeNextPath("/dashboard/settings")).toBe("/dashboard/settings");
    expect(sanitizeNextPath("//evil.example")).toBe("/dashboard/orders");
    expect(sanitizeNextPath("https://evil.example")).toBe("/dashboard/orders");
    expect(sanitizeNextPath(undefined)).toBe("/dashboard/orders");
  });
});

describe("runOwnerSetup", () => {
  const validInput = {
    email: "owner@cafe.in",
    password: "password123",
    cafeName: "Filter House",
    address: "10 Church St",
    phone: "9876543210",
    logo: null,
  };

  function makeDeps(overrides: Partial<SetupDeps> = {}): SetupDeps {
    return {
      hasExistingCafe: vi.fn(async () => false),
      createOwnerUser: vi.fn(async () => "owner-1"),
      deleteUser: vi.fn(async () => {}),
      uploadLogo: vi.fn(async () => "cafe/logo-test.webp"),
      deleteLogo: vi.fn(async () => {}),
      insertCafe: vi.fn(async () => ({ ok: true as const })),
      signInOwner: vi.fn(async () => true),
      ...overrides,
    };
  }

  it("refuses setup when a cafe already exists", async () => {
    const deps = makeDeps({ hasExistingCafe: vi.fn(async () => true) });
    const res = await runOwnerSetup(validInput, deps);
    expect(res).toEqual({ ok: false, error: "Café is already registered. Please log in." });
    expect(deps.createOwnerUser).not.toHaveBeenCalled();
    expect(deps.insertCafe).not.toHaveBeenCalled();
  });

  it("cleans up the created user and logo if cafe insert hits a duplicate race", async () => {
    const logo = new File([new Uint8Array([1, 2, 3])], "logo.webp", { type: "image/webp" });
    const deps = makeDeps({
      insertCafe: vi.fn(async () => ({ ok: false as const, duplicate: true })),
    });
    const res = await runOwnerSetup({ ...validInput, logo }, deps);
    expect(res).toEqual({ ok: false, error: "Café is already registered. Please log in." });
    expect(deps.deleteLogo).toHaveBeenCalledWith("cafe/logo-test.webp");
    expect(deps.deleteUser).toHaveBeenCalledWith("owner-1");
    expect(deps.signInOwner).not.toHaveBeenCalled();
  });

  it("creates user, inserts cafe, and signs owner in when valid", async () => {
    const deps = makeDeps();
    const res = await runOwnerSetup(validInput, deps);
    expect(res).toEqual({ ok: true, userId: "owner-1" });
    expect(deps.createOwnerUser).toHaveBeenCalledWith("owner@cafe.in", "password123");
    expect(deps.insertCafe).toHaveBeenCalledWith({
      name: "Filter House",
      address: "10 Church St",
      phone: "9876543210",
      logoPath: null,
    });
    expect(deps.signInOwner).toHaveBeenCalledWith("owner@cafe.in", "password123");
  });
});

describe("upsertStaffLogin", () => {
  function makeDeps(users: Awaited<ReturnType<StaffLoginDeps["listUsers"]>>): StaffLoginDeps {
    return {
      listUsers: vi.fn(async () => users),
      createStaffUser: vi.fn(async () => "staff-new"),
      updateStaffUser: vi.fn(async () => {}),
    };
  }

  it("creates a staff login when none exists", async () => {
    const deps = makeDeps([{ id: "owner-1", email: "owner@cafe.in", app_metadata: { role: "owner" } }]);
    const res = await upsertStaffLogin({ email: "staff@cafe.in", password: "password123" }, deps);
    expect(res).toEqual({ ok: true, email: "staff@cafe.in", created: true });
    expect(deps.createStaffUser).toHaveBeenCalledWith("staff@cafe.in", "password123");
  });

  it("updates the existing staff login on reset", async () => {
    const deps = makeDeps([
      { id: "owner-1", email: "owner@cafe.in", app_metadata: { role: "owner" } },
      { id: "staff-1", email: "old@cafe.in", app_metadata: { role: "staff" } },
    ]);
    const res = await upsertStaffLogin({ email: "staff@cafe.in", password: "newpassword" }, deps);
    expect(res).toEqual({ ok: true, email: "staff@cafe.in", created: false });
    expect(deps.updateStaffUser).toHaveBeenCalledWith("staff-1", "staff@cafe.in", "newpassword");
  });

  it("rejects with 409 when using the owner email", async () => {
    const deps = makeDeps([{ id: "owner-1", email: "owner@cafe.in", app_metadata: { role: "owner" } }]);
    const res = await upsertStaffLogin({ email: "OWNER@cafe.in", password: "password123" }, deps);
    expect(res).toEqual({
      ok: false,
      status: 409,
      error: "That email belongs to the owner account. Choose a different email for staff.",
    });
  });
});
