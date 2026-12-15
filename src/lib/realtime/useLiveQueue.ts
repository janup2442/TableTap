"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import type { StaffOrder } from "@/lib/orders/staffOrders";

const POLL_INTERVAL_MS = 5000;
const REALTIME_CONNECT_TIMEOUT_MS = 5000;

export type QueueConnectionState = "realtime" | "polling";

/**
 * Keeps the staff order queue synchronized via Supabase Realtime Postgres
 * Changes on `orders`, with automatic 5-second `GET /api/staff/orders`
 * polling fallback when `supabase.co` is unreachable (FR-15 / FR-18).
 */
export function useLiveQueue(
  initialOrders: StaffOrder[],
  onNewPlacedOrder?: () => void,
) {
  const [orders, setOrders] = useState<StaffOrder[]>(initialOrders);
  const [connectionState, setConnectionState] =
    useState<QueueConnectionState>("polling");
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const knownIdsRef = useRef<Set<string>>(
    new Set(initialOrders.map((order) => order.id)),
  );
  const onNewRef = useRef(onNewPlacedOrder);

  useEffect(() => {
    onNewRef.current = onNewPlacedOrder;
  }, [onNewPlacedOrder]);

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch("/api/staff/orders", { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as { orders?: StaffOrder[] };
      if (!body.orders) return;

      let sawNewPlaced = false;
      for (const order of body.orders) {
        if (!knownIdsRef.current.has(order.id)) {
          knownIdsRef.current.add(order.id);
          if (order.status === "placed") {
            sawNewPlaced = true;
          }
        }
      }

      setOrders(body.orders);
      if (sawNewPlaced) {
        onNewRef.current?.();
      }
    } catch {
      // Transient fetch failure; next poll or Realtime event will retry.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;

    const stopPolling = () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };

    const startPolling = () => {
      if (cancelled || pollingRef.current) return;
      setConnectionState("polling");
      pollingRef.current = setInterval(() => {
        if (typeof document !== "undefined" && document.hidden) return;
        void fetchLatest();
      }, POLL_INTERVAL_MS);
    };

    connectTimer = setTimeout(() => {
      if (!cancelled) {
        startPolling();
      }
    }, REALTIME_CONNECT_TIMEOUT_MS);

    try {
      const supabase = createClient();
      channel = supabase.channel("staff:orders");

      channel
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "orders" },
          () => {
            if (!cancelled) {
              void fetchLatest();
            }
          },
        )
        .subscribe((status) => {
          if (cancelled) return;
          if (status === "SUBSCRIBED") {
            if (connectTimer) {
              clearTimeout(connectTimer);
              connectTimer = null;
            }
            stopPolling();
            setConnectionState("realtime");
            void fetchLatest();
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            startPolling();
          }
        });
    } catch {
      startPolling();
    }

    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden && !cancelled) {
        void fetchLatest();
      }
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    return () => {
      cancelled = true;
      if (connectTimer) clearTimeout(connectTimer);
      stopPolling();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      if (channel) {
        void channel.unsubscribe();
      }
    };
  }, [fetchLatest]);

  return {
    orders,
    setOrders,
    connectionState,
    refresh: fetchLatest,
  };
}
