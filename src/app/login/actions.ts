"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseRole, sanitizeNextPath } from "@/lib/auth/roles";
import { loginSchema } from "@/lib/validation/auth";
import { log } from "@/lib/log";

export type LoginActionState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

export async function loginAction(
  _prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const parsed = loginSchema.safeParse({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    next: formData.get("next") ? String(formData.get("next")) : undefined,
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { error: "Please check your email and password.", fieldErrors };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { error: "Incorrect email or password." };
  }

  const role = parseRole(data.user);
  if (!role) {
    await supabase.auth.signOut();
    return { error: "Your account does not have café access." };
  }

  log.info("user_logged_in", { userId: data.user.id, role });
  redirect(sanitizeNextPath(parsed.data.next));
}
