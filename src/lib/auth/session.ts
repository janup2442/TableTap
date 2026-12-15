import "server-only";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRoleAccess, parseRole, type AuthSession, type UserRole } from "./roles";

/**
 * Reads the verified Supabase session from the server cookie and checks
 * `app_metadata.role`. Returns null if not signed in or missing a valid role.
 */
export async function getSession(): Promise<AuthSession | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    const role = parseRole(user);
    if (!role) return null;

    return {
      userId: user.id,
      email: user.email ?? null,
      role,
    };
  } catch {
    return null;
  }
}

/** Redirects anonymous visitors to /login. Use inside dashboard layouts and pages. */
export async function requirePageSession(): Promise<AuthSession> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

/** Enforces authentication (401) and role (403) inside API Route Handlers. */
export async function requireApiRole(allowed: readonly UserRole[]): Promise<
  | { ok: true; session: AuthSession }
  | { ok: false; response: NextResponse<{ error: string }> }
> {
  const session = await getSession();
  const access = checkRoleAccess(session, allowed);
  if (!access.ok) {
    return {
      ok: false,
      response: NextResponse.json({ error: access.error }, { status: access.status }),
    };
  }
  return { ok: true, session: access.session };
}
