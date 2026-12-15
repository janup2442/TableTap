import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ACTIVE_QUEUE_STATUSES,
  calculateWaitMinutes,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/orders/estimate";
import { isOrderExpired, paymentSecondsRemaining } from "@/lib/orders/expiry";
import { isValidOrderToken } from "@/lib/orders/token";

export type PublicOrderItem = {
  id: string;
  menu_item_id: string | null;
  name_snapshot: string;
  price_paise_snapshot: number;
  quantity: number;
};

export type PublicOrderCafe = {
  name: string;
  address: string;
  phone: string;
  logo_path: string | null;
};

export type PublicOrder = {
  id: string;
  token: string;
  order_number: number;
  order_date: string;
  type: "dine_in" | "pickup";
  table_number: number | null;
  table_label: string | null;
  customer_name: string;
  status: OrderStatus;
  payment_method: "online" | "cash";
  payment_status: PaymentStatus;
  total_paise: number;
  estimated_minutes: number | null;
  payment_seconds_remaining: number | null;
  reject_reason: string | null;
  placed_at: string | null;
  ready_at: string | null;
  completed_at: string | null;
  created_at: string;
  items: PublicOrderItem[];
  cafe: PublicOrderCafe | null;
};

export type PublicOrderResult =
  | { status: "ok"; order: PublicOrder }
  | { status: "not_found" }
  | { status: "unavailable" };

const ORDER_PUBLIC_COLUMNS =
  "id, token, order_number, order_date, type, table_id, customer_name, status, payment_method, payment_status, total_paise, estimated_minutes, reject_reason, placed_at, ready_at, completed_at, created_at";

/**
 * Loads a single order by secret token without exposing `customer_phone` or
 * payment gateway secrets (Requirement 8.4). Also enforces lazy 15-minute
 * `pending_payment` expiry and calculates live queue wait estimate.
 */
export async function loadPublicOrderByToken(
  token: string,
): Promise<PublicOrderResult> {
  if (!isValidOrderToken(token)) {
    return { status: "not_found" };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const admin = createAdminClient();
    const work = (async (): Promise<PublicOrderResult> => {
      const { data: rawOrder, error: orderError } = await admin
        .from("orders")
        .select(ORDER_PUBLIC_COLUMNS)
        .eq("token", token)
        .maybeSingle();

      if (orderError) {
        return { status: "unavailable" };
      }
      if (!rawOrder) {
        return { status: "not_found" };
      }

      let currentStatus = rawOrder.status as OrderStatus;
      if (
        isOrderExpired({
          status: currentStatus,
          created_at: rawOrder.created_at,
        })
      ) {
        const { data: expiredRow } = await admin
          .from("orders")
          .update({ status: "cancelled" })
          .eq("id", rawOrder.id)
          .eq("status", "pending_payment")
          .select("status")
          .maybeSingle();
        currentStatus = (expiredRow?.status as OrderStatus | undefined) ?? "cancelled";
      }

      const isActiveQueue = (ACTIVE_QUEUE_STATUSES as readonly string[]).includes(
        currentStatus,
      );

      const [itemsRes, cafeRes, tableRes, aheadRes] = await Promise.all([
        admin
          .from("order_items")
          .select("id, menu_item_id, name_snapshot, price_paise_snapshot, quantity")
          .eq("order_id", rawOrder.id)
          .order("created_at", { ascending: true }),
        admin
          .from("cafe")
          .select("name, address, phone, logo_path, base_minutes, per_order_minutes")
          .limit(1)
          .maybeSingle(),
        rawOrder.table_id
          ? admin
              .from("tables")
              .select("number, label")
              .eq("id", rawOrder.table_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        isActiveQueue
          ? admin
              .from("orders")
              .select("id", { count: "exact", head: true })
              .in("status", [...ACTIVE_QUEUE_STATUSES])
              .lt("created_at", rawOrder.created_at)
          : Promise.resolve({ count: null, error: null }),
      ]);

      const cafe = cafeRes.data;
      const estimatedMinutes = isActiveQueue
        ? calculateWaitMinutes(
            cafe?.base_minutes ?? 10,
            cafe?.per_order_minutes ?? 4,
            aheadRes.count ?? 0,
          )
        : null;

      const secondsLeft =
        currentStatus === "pending_payment"
          ? paymentSecondsRemaining(rawOrder.created_at)
          : null;

      return {
        status: "ok",
        order: {
          id: rawOrder.id,
          token: rawOrder.token,
          order_number: rawOrder.order_number,
          order_date: rawOrder.order_date,
          type: rawOrder.type as "dine_in" | "pickup",
          table_number: tableRes.data?.number ?? null,
          table_label: tableRes.data?.label ?? null,
          customer_name: rawOrder.customer_name,
          status: currentStatus,
          payment_method: rawOrder.payment_method as "online" | "cash",
          payment_status: rawOrder.payment_status as PaymentStatus,
          total_paise: rawOrder.total_paise,
          estimated_minutes: estimatedMinutes,
          payment_seconds_remaining: secondsLeft,
          reject_reason: rawOrder.reject_reason,
          placed_at: rawOrder.placed_at,
          ready_at: rawOrder.ready_at,
          completed_at: rawOrder.completed_at,
          created_at: rawOrder.created_at,
          items: itemsRes.data ?? [],
          cafe: cafe
            ? {
                name: cafe.name,
                address: cafe.address,
                phone: cafe.phone,
                logo_path: cafe.logo_path,
              }
            : null,
        },
      };
    })();

    const timeout = new Promise<PublicOrderResult>((resolve) => {
      timer = setTimeout(() => resolve({ status: "unavailable" }), 4000);
    });

    return await Promise.race([work, timeout]);
  } catch {
    return { status: "unavailable" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
