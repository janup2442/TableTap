import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { removeMenuImage, uploadMenuImage, validateImageFile } from "@/lib/images/upload";
import { setupSchema } from "@/lib/validation/auth";
import { log } from "@/lib/log";

export type SetupDeps = {
  hasExistingCafe: () => Promise<boolean>;
  createOwnerUser: (email: string, password: string) => Promise<string>;
  deleteUser: (userId: string) => Promise<void>;
  uploadLogo: (file: File) => Promise<string>;
  deleteLogo: (path: string) => Promise<void>;
  insertCafe: (input: {
    name: string;
    address: string;
    phone: string;
    logoPath: string | null;
  }) => Promise<{ ok: true } | { ok: false; duplicate: boolean }>;
  signInOwner: (email: string, password: string) => Promise<boolean>;
};

export type SetupResult =
  | { ok: true; userId: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Pure-dependency owner setup service: checks no cafe exists, creates owner
 * auth user with `app_metadata.role = "owner"`, inserts the single cafe row,
 * cleans up if the insert races, and signs the owner in.
 */
export async function runOwnerSetup(
  raw: {
    email: string;
    password: string;
    cafeName: string;
    address: string;
    phone: string;
    logo: File | null;
  },
  deps: SetupDeps,
): Promise<SetupResult> {
  if (await deps.hasExistingCafe()) {
    return { ok: false, error: "Café is already registered. Please log in." };
  }

  const parsed = setupSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }

  const logoFile = raw.logo && raw.logo.size > 0 ? raw.logo : null;
  if (logoFile) {
    const imageError = validateImageFile(logoFile);
    if (imageError) {
      return {
        ok: false,
        error: "Please fix the highlighted fields.",
        fieldErrors: { logo: imageError },
      };
    }
  }

  let userId: string;
  try {
    userId = await deps.createOwnerUser(parsed.data.email, parsed.data.password);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not create owner account.";
    return { ok: false, error: message };
  }

  let logoPath: string | null = null;
  if (logoFile) {
    try {
      logoPath = await deps.uploadLogo(logoFile);
    } catch {
      await deps.deleteUser(userId).catch(() => {});
      return { ok: false, error: "Could not upload café logo. Please try again." };
    }
  }

  const inserted = await deps.insertCafe({
    name: parsed.data.cafeName,
    address: parsed.data.address,
    phone: parsed.data.phone,
    logoPath,
  });

  if (!inserted.ok) {
    if (logoPath) {
      await deps.deleteLogo(logoPath).catch(() => {});
    }
    await deps.deleteUser(userId).catch(() => {});
    return {
      ok: false,
      error: inserted.duplicate
        ? "Café is already registered. Please log in."
        : "Could not save café profile. Please try again.",
    };
  }

  const signedIn = await deps.signInOwner(parsed.data.email, parsed.data.password);
  if (!signedIn) {
    return {
      ok: false,
      error: "Account created, but automatic sign-in failed. Please log in.",
    };
  }

  log.info("owner_setup_completed", { userId });
  return { ok: true, userId };
}

/** Checks whether the single `cafe` row already exists. */
export async function cafeExists(): Promise<boolean> {
  const { count, error } = await createAdminClient()
    .from("cafe")
    .select("id", { head: true, count: "exact" });
  if (error) {
    throw new Error("Could not check café registration.");
  }
  return (count ?? 0) > 0;
}

export function createSupabaseSetupDeps(
  signInFn: (email: string, password: string) => Promise<boolean>,
): SetupDeps {
  const admin = createAdminClient();
  return {
    hasExistingCafe: cafeExists,
    createOwnerUser: async (email, password) => {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { role: "owner" },
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? "Could not create owner account.");
      }
      return data.user.id;
    },
    deleteUser: async (userId) => {
      await admin.auth.admin.deleteUser(userId);
    },
    uploadLogo: (file) => uploadMenuImage(file, "cafe/logo"),
    deleteLogo: (path) => removeMenuImage(path),
    insertCafe: async ({ name, address, phone, logoPath }) => {
      const { error } = await admin.from("cafe").insert({
        singleton: true,
        name,
        address,
        phone,
        logo_path: logoPath,
      });
      if (error) {
        return { ok: false, duplicate: error.code === "23505" };
      }
      return { ok: true };
    },
    signInOwner: signInFn,
  };
}
