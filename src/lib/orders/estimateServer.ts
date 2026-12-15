import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import {
  ACTIVE_QUEUE_STATUSES,
  calculateWaitMinutes,
} from "@/lib/orders/estimate";

/**
 * Computes the live wait estimate (`base_minutes + per_order_minutes * orders_ahead`)
 * for an active order (`placed`, `accepted`, `preparing`), or `null` otherwise.
 */
export async function computeLiveEstimatedMinutes(
  admin: SupabaseClient<Database>,
  order: { status: string; created_at: string },
): Promise<number | null> {
  if (!(ACTIVE_QUEUE_STATUSES as readonly string[]).includes(order.status)) {
    return null;
  }

  const [cafeRes, aheadRes] = await Promise.all([
    admin
      .from("cafe")
      .select("base_minutes, per_order_minutes")
      .limit(1)
      .maybeSingle(),
    admin
      .from("orders")
      .select("id", { count: "exact", head: true })
      .in("status", [...ACTIVE_QUEUE_STATUSES])
      .lt("created_at", order.created_at),
  ]);

  return calculateWaitMinutes(
    cafeRes.data?.base_minutes ?? 8,
    cafeRes.data?.per_order_minutes ?? 3,
    aheadRes.count ?? 0,
  );
}
