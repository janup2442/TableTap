import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { staffLoginSchema } from "@/lib/validation/auth";
import { log } from "@/lib/log";

export type AuthUserSummary = {
  id: string;
  email?: string;
  app_metadata?: Record<string, unknown>;
};

export type StaffLoginDeps = {
  listUsers: () => Promise<AuthUserSummary[]>;
  createStaffUser: (email: string, password: string) => Promise<string>;
  updateStaffUser: (userId: string, email: string, password: string) => Promise<void>;
};

export type StaffLoginResult =
  | { ok: true; email: string; created: boolean }
  | { ok: false; status: 400 | 409 | 502; error: string };

/** Creates or resets the single shared staff login (`app_metadata.role = "staff"`). */
export async function upsertStaffLogin(
  raw: unknown,
  deps: StaffLoginDeps,
): Promise<StaffLoginResult> {
  const parsed = staffLoginSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Invalid email or password.",
    };
  }

  const { email, password } = parsed.data;
  const normalized = email.toLowerCase();

  let users: AuthUserSummary[];
  try {
    users = await deps.listUsers();
  } catch {
    return { ok: false, status: 502, error: "Could not reach auth service." };
  }

  const ownerCollision = users.find(
    (u) =>
      u.email?.toLowerCase() === normalized &&
      u.app_metadata?.role !== "staff",
  );
  if (ownerCollision) {
    return {
      ok: false,
      status: 409,
      error: "That email belongs to the owner account. Choose a different email for staff.",
    };
  }

  const existingStaff = users.find((u) => u.app_metadata?.role === "staff");
  try {
    if (existingStaff) {
      await deps.updateStaffUser(existingStaff.id, email, password);
      log.info("staff_login_reset", { userId: existingStaff.id });
      return { ok: true, email, created: false };
    }

    const userId = await deps.createStaffUser(email, password);
    log.info("staff_login_created", { userId });
    return { ok: true, email, created: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not save staff login.";
    return { ok: false, status: 502, error: message };
  }
}

export function createSupabaseStaffLoginDeps(): StaffLoginDeps {
  const admin = createAdminClient();
  return {
    listUsers: async () => {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (error) throw new Error(error.message);
      return data.users;
    },
    createStaffUser: async (email, password) => {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role: "staff" },
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? "Could not create staff login.");
      }
      return data.user.id;
    },
    updateStaffUser: async (userId, email, password) => {
      const { error } = await admin.auth.admin.updateUserById(userId, {
        email,
        password,
        email_confirm: true,
        app_metadata: { role: "staff" },
      });
      if (error) throw new Error(error.message);
    },
  };
}

/** Finds the configured shared staff email (if any) without exposing credentials. */
export async function findStaffEmail(): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) return null;
  const staff = data.users.find((u) => u.app_metadata?.role === "staff");
  return staff?.email ?? null;
}
