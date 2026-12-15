"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { isTerminalStatus } from "@/lib/orders/estimate";
import type { PublicOrder } from "@/lib/orders/readOrder";

const POLL_INTERVAL_MS = 5000;
const REALTIME_CONNECT_TIMEOUT_MS = 5000;

export type LiveConnectionState = "realtime" | "polling" | "done";

/**
 * Keeps a customer's PublicOrder fresh without requiring any direct DB query:
 * tries Supabase Realtime Broadcast on `order:<token>`, automatically falls
 * back to 5-second `GET /api/orders/<token>` polling if Realtime is blocked or
 * drops (FR-18), pauses while the browser tab is hidden, and stops on terminal
 * statuses.
 */
export function useLiveOrder(initialOrder: PublicOrder) {
  const [order, setOrder] = useState<PublicOrder>(initialOrder);
  const [connectionState, setConnectionState] = useState<LiveConnectionState>(
    isTerminalStatus(initialOrder.status) ? "done" : "polling",
  );
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const token = initialOrder.token;
  const terminal = isTerminalStatus(order.status);

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const body = (await res.json()) as { order?: PublicOrder };
      if (body.order) {
        setOrder(body.order);
        if (isTerminalStatus(body.order.status)) {
          setConnectionState("done");
        }
      }
    } catch {
      // Transient fetch error; next tick or visibility restore will retry.
    }
  }, [token]);

  useEffect(() => {
    if (terminal) {
      return;
    }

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

    // Fallback timer ensures we poll every 5s even if Realtime never connects.
    connectTimer = setTimeout(() => {
      if (!cancelled) {
        startPolling();
      }
    }, REALTIME_CONNECT_TIMEOUT_MS);

    try {
      const supabase = createClient();
      channel = supabase.channel(`order:${token}`, {
        config: { broadcast: { self: false } },
      });

      channel
        .on("broadcast", { event: "status_changed" }, () => {
          if (!cancelled) {
            void fetchLatest();
          }
        })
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
  }, [token, terminal, fetchLatest]);

  return {
    order,
    connectionState: terminal ? ("done" as const) : connectionState,
    refresh: fetchLatest,
  };
}
