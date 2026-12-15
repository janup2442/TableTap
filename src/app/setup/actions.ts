"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseSetupDeps, runOwnerSetup } from "@/lib/auth/setup";

export type SetupActionState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

export async function setupOwnerAction(
  _prevState: SetupActionState,
  formData: FormData,
): Promise<SetupActionState> {
  const logoEntry = formData.get("logo");
  const logo = logoEntry instanceof File && logoEntry.size > 0 ? logoEntry : null;

  const result = await runOwnerSetup(
    {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      cafeName: String(formData.get("cafeName") ?? ""),
      address: String(formData.get("address") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      logo,
    },
    createSupabaseSetupDeps(async (email, password) => {
      const supabase = await createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return !error;
    }),
  );

  if (!result.ok) {
    return { error: result.error, fieldErrors: result.fieldErrors };
  }

  redirect("/dashboard/orders");
}
