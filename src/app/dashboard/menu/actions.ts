"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { removeMenuImage, uploadMenuImage, validateImageFile } from "@/lib/images/upload";
import { log } from "@/lib/log";
import { canDeleteCategory, computeReorderUpdates } from "@/lib/menu/helpers";
import { createClient } from "@/lib/supabase/server";
import { categorySchema, parseMenuItemInput, uuidSchema } from "@/lib/validation/menu";

export type ActionResult =
  | { ok: true; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

async function requireOwner() {
  const session = await getSession();
  if (!session) return { ok: false as const, error: "Please sign in again." };
  if (session.role !== "owner") {
    return { ok: false as const, error: "Only the café owner can edit the menu." };
  }
  return { ok: true as const, session };
}

export async function createCategoryAction(name: string): Promise<ActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  const parsed = categorySchema.safeParse({ name });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid category name.",
    };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("categories")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextSort = existing && existing.length > 0 ? existing[0].sort_order + 1 : 0;

  const { error } = await supabase.from("categories").insert({
    name: parsed.data.name,
    sort_order: nextSort,
  });

  if (error) {
    return { ok: false, error: "Could not create category." };
  }

  revalidatePath("/dashboard/menu");
  revalidatePath("/");
  return { ok: true, message: `Added "${parsed.data.name}".` };
}

export async function updateCategoryAction(id: string, name: string): Promise<ActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  if (!uuidSchema.safeParse(id).success) {
    return { ok: false, error: "Invalid category." };
  }

  const parsed = categorySchema.safeParse({ name });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid category name.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("categories")
    .update({ name: parsed.data.name })
    .eq("id", id);

  if (error) {
    return { ok: false, error: "Could not update category." };
  }

  revalidatePath("/dashboard/menu");
  revalidatePath("/");
  return { ok: true, message: "Category updated." };
}

export async function reorderCategoryAction(
  id: string,
  direction: "up" | "down",
): Promise<ActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  if (!uuidSchema.safeParse(id).success) {
    return { ok: false, error: "Invalid category." };
  }

  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("categories")
    .select("id, sort_order")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error || !rows) {
    return { ok: false, error: "Could not load categories." };
  }

  const updates = computeReorderUpdates(
    rows.map((r) => r.id),
    id,
    direction,
  );
  if (!updates) return { ok: true };

  for (const row of updates) {
    const { error: updErr } = await supabase
      .from("categories")
      .update({ sort_order: row.sortOrder })
      .eq("id", row.id);
    if (updErr) {
      return { ok: false, error: "Could not reorder categories." };
    }
  }

  revalidatePath("/dashboard/menu");
  revalidatePath("/");
  return { ok: true };
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  if (!uuidSchema.safeParse(id).success) {
    return { ok: false, error: "Invalid category." };
  }

  const supabase = await createClient();
  const [{ data: category }, { count, error: countError }] = await Promise.all([
    supabase.from("categories").select("id, name").eq("id", id).maybeSingle(),
    supabase
      .from("menu_items")
      .select("id", { head: true, count: "exact" })
      .eq("category_id", id),
  ]);

  if (!category) {
    return { ok: false, error: "Category not found." };
  }
  if (countError) {
    return { ok: false, error: "Could not verify category items." };
  }

  const guard = canDeleteCategory(category.name, count ?? 0);
  if (!guard.allowed) {
    return { ok: false, error: guard.error };
  }

  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      return {
        ok: false,
        error: `Remove or move all items in "${category.name}" before deleting it.`,
      };
    }
    return { ok: false, error: "Could not delete category." };
  }

  revalidatePath("/dashboard/menu");
  revalidatePath("/");
  return { ok: true, message: `Deleted "${category.name}".` };
}

export async function saveMenuItemAction(formData: FormData): Promise<ActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  const rawId = String(formData.get("id") ?? "").trim();
  const itemId = rawId ? rawId : null;
  if (itemId && !uuidSchema.safeParse(itemId).success) {
    return { ok: false, error: "Invalid menu item ID." };
  }

  const parsed = parseMenuItemInput({
    categoryId: String(formData.get("categoryId") ?? ""),
    name: String(formData.get("name") ?? ""),
    description: String(formData.get("description") ?? ""),
    priceRupees: String(formData.get("priceRupees") ?? ""),
    isVeg: formData.get("isVeg") === "true",
    available: formData.get("available") === "on" || formData.get("available") === "true",
  });

  if (!parsed.ok) {
    return { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors };
  }

  const photoEntry = formData.get("photo");
  const photoFile = photoEntry instanceof File && photoEntry.size > 0 ? photoEntry : null;
  const removePhoto = formData.get("removePhoto") === "on";

  if (photoFile) {
    const imageError = validateImageFile(photoFile);
    if (imageError) {
      return {
        ok: false,
        error: "Please fix the highlighted fields.",
        fieldErrors: { photo: imageError },
      };
    }
  }

  const supabase = await createClient();

  if (!itemId) {
    const { data: existingInCat } = await supabase
      .from("menu_items")
      .select("sort_order")
      .eq("category_id", parsed.data.categoryId)
      .order("sort_order", { ascending: false })
      .limit(1);

    const nextSort =
      existingInCat && existingInCat.length > 0 ? existingInCat[0].sort_order + 1 : 0;

    const { data: inserted, error: insertError } = await supabase
      .from("menu_items")
      .insert({
        category_id: parsed.data.categoryId,
        name: parsed.data.name,
        description: parsed.data.description,
        price_paise: parsed.data.pricePaise,
        is_veg: parsed.data.isVeg,
        available: parsed.data.available,
        sort_order: nextSort,
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      return { ok: false, error: "Could not create menu item." };
    }

    if (photoFile) {
      try {
        const imagePath = await uploadMenuImage(photoFile, `items/${inserted.id}`);
        const { error: photoUpdateError } = await supabase
          .from("menu_items")
          .update({ image_path: imagePath })
          .eq("id", inserted.id);
        if (photoUpdateError) {
          await removeMenuImage(imagePath).catch(() => {});
          return { ok: false, error: "Item created, but saving the photo failed." };
        }
      } catch {
        return { ok: false, error: "Item created, but uploading the photo failed." };
      }
    }

    log.info("menu_item_created", { userId: owner.session.userId, itemId: inserted.id });
    revalidatePath("/dashboard/menu");
    revalidatePath("/");
    return { ok: true, message: `Added "${parsed.data.name}".` };
  }

  const { data: existing, error: fetchError } = await supabase
    .from("menu_items")
    .select("id, image_path, category_id, sort_order")
    .eq("id", itemId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { ok: false, error: "Menu item not found." };
  }

  let nextImagePath = existing.image_path;
  if (photoFile) {
    try {
      nextImagePath = await uploadMenuImage(photoFile, `items/${itemId}`, existing.image_path);
    } catch {
      return { ok: false, error: "Could not upload photo. Please try again." };
    }
  } else if (removePhoto && existing.image_path) {
    await removeMenuImage(existing.image_path).catch(() => {});
    nextImagePath = null;
  }

  let nextSortOrder = existing.sort_order;
  if (parsed.data.categoryId !== existing.category_id) {
    const { data: targetItems } = await supabase
      .from("menu_items")
      .select("sort_order")
      .eq("category_id", parsed.data.categoryId)
      .order("sort_order", { ascending: false })
      .limit(1);
    nextSortOrder = targetItems && targetItems.length > 0 ? targetItems[0].sort_order + 1 : 0;
  }

  const { error: updateError } = await supabase
    .from("menu_items")
    .update({
      category_id: parsed.data.categoryId,
      name: parsed.data.name,
      description: parsed.data.description,
      price_paise: parsed.data.pricePaise,
      is_veg: parsed.data.isVeg,
      available: parsed.data.available,
      image_path: nextImagePath,
      sort_order: nextSortOrder,
    })
    .eq("id", itemId);

  if (updateError) {
    return { ok: false, error: "Could not save menu item." };
  }

  log.info("menu_item_updated", { userId: owner.session.userId, itemId });
  revalidatePath("/dashboard/menu");
  revalidatePath("/");
  return { ok: true, message: `Saved "${parsed.data.name}".` };
}

export async function reorderMenuItemAction(
  id: string,
  direction: "up" | "down",
): Promise<ActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  if (!uuidSchema.safeParse(id).success) {
    return { ok: false, error: "Invalid menu item." };
  }

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("menu_items")
    .select("id, category_id")
    .eq("id", id)
    .maybeSingle();

  if (!target) {
    return { ok: false, error: "Menu item not found." };
  }

  const { data: siblings, error } = await supabase
    .from("menu_items")
    .select("id, sort_order")
    .eq("category_id", target.category_id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error || !siblings) {
    return { ok: false, error: "Could not load category items." };
  }

  const updates = computeReorderUpdates(
    siblings.map((s) => s.id),
    id,
    direction,
  );
  if (!updates) return { ok: true };

  for (const row of updates) {
    const { error: updErr } = await supabase
      .from("menu_items")
      .update({ sort_order: row.sortOrder })
      .eq("id", row.id);
    if (updErr) {
      return { ok: false, error: "Could not reorder items." };
    }
  }

  revalidatePath("/dashboard/menu");
  revalidatePath("/");
  return { ok: true };
}

export async function deleteMenuItemAction(id: string): Promise<ActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  if (!uuidSchema.safeParse(id).success) {
    return { ok: false, error: "Invalid menu item." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("menu_items")
    .select("id, name, image_path")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: "Menu item not found." };
  }

  const { error } = await supabase.from("menu_items").delete().eq("id", id);
  if (error) {
    return { ok: false, error: "Could not delete menu item." };
  }

  if (existing.image_path) {
    await removeMenuImage(existing.image_path).catch(() => {});
  }

  log.info("menu_item_deleted", { userId: owner.session.userId, itemId: id });
  revalidatePath("/dashboard/menu");
  revalidatePath("/");
  return { ok: true, message: `Deleted "${existing.name}".` };
}
