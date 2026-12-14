"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { removeMenuImage, uploadMenuImage, validateImageFile } from "@/lib/images/upload";
import { createClient } from "@/lib/supabase/server";
import { cafeSettingsSchema } from "@/lib/validation/auth";
import { log } from "@/lib/log";

export type CafeSettingsActionState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string>;
};

export async function updateCafeSettingsAction(
  _prevState: CafeSettingsActionState,
  formData: FormData,
): Promise<CafeSettingsActionState> {
  const session = await getSession();
  if (!session) {
    return { error: "Please sign in again." };
  }
  if (session.role !== "owner") {
    return { error: "Only the café owner can change settings." };
  }

  const parsed = cafeSettingsSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    address: String(formData.get("address") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    baseMinutes: formData.get("baseMinutes"),
    perOrderMinutes: formData.get("perOrderMinutes"),
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { error: "Please fix the highlighted fields.", fieldErrors };
  }

  const logoEntry = formData.get("logo");
  const logoFile = logoEntry instanceof File && logoEntry.size > 0 ? logoEntry : null;
  const removeLogo = formData.get("removeLogo") === "on";

  if (logoFile) {
    const imageError = validateImageFile(logoFile);
    if (imageError) {
      return {
        error: "Please fix the highlighted fields.",
        fieldErrors: { logo: imageError },
      };
    }
  }

  const supabase = await createClient();
  const { data: existing, error: fetchError } = await supabase
    .from("cafe")
    .select("id, logo_path")
    .limit(1)
    .maybeSingle();

  if (fetchError || !existing) {
    return { error: "Café profile not found." };
  }

  let nextLogoPath: string | null = existing.logo_path;
  if (logoFile) {
    try {
      nextLogoPath = await uploadMenuImage(logoFile, "cafe/logo", existing.logo_path);
    } catch {
      return { error: "Could not upload logo. Please try again." };
    }
  } else if (removeLogo && existing.logo_path) {
    await removeMenuImage(existing.logo_path).catch(() => {});
    nextLogoPath = null;
  }

  const { error: updateError } = await supabase
    .from("cafe")
    .update({
      name: parsed.data.name,
      address: parsed.data.address,
      phone: parsed.data.phone,
      base_minutes: parsed.data.baseMinutes,
      per_order_minutes: parsed.data.perOrderMinutes,
      logo_path: nextLogoPath,
    })
    .eq("id", existing.id);

  if (updateError) {
    return { error: "Could not save café settings. Please try again." };
  }

  log.info("cafe_settings_updated", { userId: session.userId });
  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/settings");
  return { success: "Café settings saved." };
}
