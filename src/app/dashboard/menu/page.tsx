import { Suspense } from "react";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MenuManager } from "./MenuManager";

export const metadata = {
  title: "Menu | TableTap",
};

async function MenuContent() {
  await connection();
  const session = await requirePageSession();
  const supabase = await createClient();

  const [{ data: categories }, { data: items }] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, sort_order")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("menu_items")
      .select("id, category_id, name, description, price_paise, image_path, is_veg, available, sort_order")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  return (
    <MenuManager
      isOwner={session.role === "owner"}
      categories={categories ?? []}
      items={items ?? []}
    />
  );
}

export default function MenuPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading menu...</p>}>
      <MenuContent />
    </Suspense>
  );
}
