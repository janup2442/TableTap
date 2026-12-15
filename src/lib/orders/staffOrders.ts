import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { OrderStatus, PaymentStatus } from "@/lib/orders/estimate";

export type StaffOrderItem = {
  id: string;
  name_snapshot: string;
  price_paise_snapshot: number;
  quantity: number;
};

export type StaffOrder = {
  id: string;
  order_number: number;
  order_date: string;
  type: "dine_in" | "pickup";
  table_number: number | null;
  table_label: string | null;
  customer_name: string;
  customer_phone: string;
  status: OrderStatus;
  payment_method: "online" | "cash";
  payment_status: PaymentStatus;
  total_paise: number;
  refund_id: string | null;
  reject_reason: string | null;
  placed_at: string | null;
  ready_at: string | null;
  completed_at: string | null;
  created_at: string;
  items: StaffOrderItem[];
};

const QUEUE_STATUSES = ["placed", "accepted", "preparing", "ready"] as const;

/** Returns current date formatted YYYY-MM-DD in Asia/Kolkata (IST). */
export function currentIstDateString(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Loads the staff order queue (New, Preparing, Ready, and Completed today in IST),
 * plus any orders still awaiting a refund (`refund_pending`) so owners can
 * retry failed Razorpay refunds (Requirement 9.5).
 * Never includes `pending_payment` orders.
 */
export async function loadStaffOrders(
  supabase: SupabaseClient<Database>,
  now: Date = new Date(),
): Promise<{ ok: true; orders: StaffOrder[] } | { ok: false; error: string }> {
  const todayIst = currentIstDateString(now);

  const { data: rows, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, order_date, type, table_id, customer_name, customer_phone, status, payment_method, payment_status, total_paise, refund_id, reject_reason, placed_at, ready_at, completed_at, created_at",
    )
    .or(
      `status.in.(${QUEUE_STATUSES.join(",")}),and(status.eq.completed,order_date.eq.${todayIst}),payment_status.eq.refund_pending`,
    )
    .order("created_at", { ascending: true });

  if (error) {
    return { ok: false, error: error.message };
  }

  const ordersList = rows ?? [];
  if (ordersList.length === 0) {
    return { ok: true, orders: [] };
  }

  const orderIds = ordersList.map((o) => o.id);
  const tableIds = Array.from(
    new Set(ordersList.map((o) => o.table_id).filter((id): id is string => Boolean(id))),
  );

  const [itemsRes, tablesRes] = await Promise.all([
    supabase
      .from("order_items")
      .select("id, order_id, name_snapshot, price_paise_snapshot, quantity")
      .in("order_id", orderIds)
      .order("created_at", { ascending: true }),
    tableIds.length > 0
      ? supabase.from("tables").select("id, number, label").in("id", tableIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (itemsRes.error) {
    return { ok: false, error: itemsRes.error.message };
  }

  const itemsByOrder = new Map<string, StaffOrderItem[]>();
  for (const item of itemsRes.data ?? []) {
    const bucket = itemsByOrder.get(item.order_id) ?? [];
    bucket.push({
      id: item.id,
      name_snapshot: item.name_snapshot,
      price_paise_snapshot: item.price_paise_snapshot,
      quantity: item.quantity,
    });
    itemsByOrder.set(item.order_id, bucket);
  }

  const tableById = new Map<string, { number: number; label: string | null }>();
  for (const tbl of tablesRes.data ?? []) {
    tableById.set(tbl.id, { number: tbl.number, label: tbl.label });
  }

  return {
    ok: true,
    orders: ordersList.map((row) => {
      const table = row.table_id ? tableById.get(row.table_id) : undefined;
      return {
        id: row.id,
        order_number: row.order_number,
        order_date: row.order_date,
        type: row.type as "dine_in" | "pickup",
        table_number: table?.number ?? null,
        table_label: table?.label ?? null,
        customer_name: row.customer_name,
        customer_phone: row.customer_phone,
        status: row.status as OrderStatus,
        payment_method: row.payment_method as "online" | "cash",
        payment_status: row.payment_status as PaymentStatus,
        total_paise: row.total_paise,
        refund_id: row.refund_id,
        reject_reason: row.reject_reason,
        placed_at: row.placed_at,
        ready_at: row.ready_at,
        completed_at: row.completed_at,
        created_at: row.created_at,
        items: itemsByOrder.get(row.id) ?? [],
      };
    }),
  };
}
