import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type PublicCafe = {
  name: string;
  address: string;
  phone: string;
  logo_path: string | null;
  accepting_orders: boolean;
};

export type PublicTable = {
  id: string;
  number: number;
  label: string | null;
};

export type PublicCategory = {
  id: string;
  name: string;
  sort_order: number;
};

export type PublicMenuItem = {
  id: string;
  category_id: string;
  name: string;
  description: string;
  price_paise: number;
  image_path: string | null;
  is_veg: boolean;
  available: boolean;
  sort_order: number;
};

export type PublicMenuLoadResult =
  | {
      status: "ready";
      cafe: PublicCafe | null;
      table: PublicTable | null;
      categories: PublicCategory[];
      items: PublicMenuItem[];
    }
  | { status: "table_not_found" }
  | { status: "unavailable" };

/** Parses a positive integer table number route param ("1".."999"). */
export function parseTableNumberParam(raw: string): number | null {
  if (!/^[1-9]\d{0,2}$/.test(raw)) return null;
  return Number(raw);
}

/**
 * Loads public menu data on the server so customer browsers never call
 * `*.supabase.co` directly (FR-18).
 */
export async function loadPublicMenuData(
  tableNumber: number | null,
): Promise<PublicMenuLoadResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const admin = createAdminClient();
    const queryPromise = Promise.all([
      admin
        .from("cafe")
        .select("name, address, phone, logo_path, accepting_orders")
        .limit(1)
        .maybeSingle(),
      admin
        .from("categories")
        .select("id, name, sort_order")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      admin
        .from("menu_items")
        .select(
          "id, category_id, name, description, price_paise, image_path, is_veg, available, sort_order",
        )
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      tableNumber !== null
        ? admin
            .from("tables")
            .select("id, number, label")
            .eq("number", tableNumber)
            .eq("active", true)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), 4000);
    });

    const [cafeRes, catRes, itemRes, tableRes] = await Promise.race([
      queryPromise,
      timeoutPromise,
    ]);

    if (cafeRes.error || catRes.error || itemRes.error || tableRes.error) {
      return { status: "unavailable" };
    }

    if (tableNumber !== null && !tableRes.data) {
      return { status: "table_not_found" };
    }

    return {
      status: "ready",
      cafe: cafeRes.data,
      table: tableRes.data,
      categories: catRes.data ?? [],
      items: itemRes.data ?? [],
    };
  } catch {
    return { status: "unavailable" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
