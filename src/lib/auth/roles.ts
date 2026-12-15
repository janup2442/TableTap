export type UserRole = "owner" | "staff";

export type AuthSession = {
  userId: string;
  email: string | null;
  role: UserRole;
};

/** Reads the trusted app_metadata.role claim; returns null for unknown roles. */
export function parseRole(
  user: { app_metadata?: Record<string, unknown> | null } | null | undefined,
): UserRole | null {
  const role = user?.app_metadata?.role;
  if (role === "owner" || role === "staff") return role;
  return null;
}

export type RoleAccessResult =
  | { ok: true; session: AuthSession }
  | { ok: false; status: 401 | 403; error: string };

/** Pure role guard used by API routes and unit tests. */
export function checkRoleAccess(
  session: AuthSession | null,
  allowed: readonly UserRole[],
): RoleAccessResult {
  if (!session) {
    return { ok: false, status: 401, error: "Authentication required." };
  }
  if (!allowed.includes(session.role)) {
    return { ok: false, status: 403, error: "Owner access required." };
  }
  return { ok: true, session };
}

/** Keeps post-login redirects inside this app and off open redirects. */
export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/dashboard/orders";
  }
  return next;
}
