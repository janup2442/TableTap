"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { Badge, Card, buttonClasses } from "@/components/ui";
import { formatPaise } from "@/lib/money";
import {
  customerOrderStatusLabel,
  ORDER_STATUS_TONES,
} from "@/lib/orders/estimate";
import { useMyOrders } from "@/lib/orders/myOrdersStorage";
import type { PublicOrder } from "@/lib/orders/readOrder";

export function MyOrdersList() {
  const savedOrders = useMyOrders();
  const [liveByToken, setLiveByToken] = useState<Record<string, PublicOrder>>(
    {},
  );

  useEffect(() => {
    if (savedOrders.length === 0) return;
    let cancelled = false;

    async function refreshStatuses() {
      const results = await Promise.allSettled(
        savedOrders.map(async (ref) => {
          const res = await fetch(`/api/orders/${encodeURIComponent(ref.token)}`, {
            cache: "no-store",
          });
          if (!res.ok) return null;
          const body = (await res.json()) as { order?: PublicOrder };
          return body.order ?? null;
        }),
      );

      if (cancelled) return;
      const next: Record<string, PublicOrder> = {};
      for (const result of results) {
        if (result.status === "fulfilled" && result.value) {
          next[result.value.token] = result.value;
        }
      }
      setLiveByToken(next);
    }

    void refreshStatuses();
    return () => {
      cancelled = true;
    };
  }, [savedOrders]);

  return (
    <div className="flex min-h-full flex-1 flex-col bg-page">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-16 w-full max-w-3xl items-center justify-between gap-3 px-4 py-2">
          <div className="flex items-center gap-3">
            <Logo className="shrink-0" />
            <div>
              <h1 className="text-lg font-bold text-ink">My orders</h1>
              <p className="text-xs text-muted">Saved on this browser</p>
            </div>
          </div>

          <Link href="/" className={buttonClasses("outline")}>
            Browse menu
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        {savedOrders.length === 0 ? (
          <Card className="mx-auto max-w-lg text-center">
            <h2 className="text-lg font-bold text-ink">No orders yet</h2>
            <p className="mt-1 text-sm text-muted">
              Orders you place on this device will appear here so you can check
              their status anytime.
            </p>
            <div className="mt-5 flex justify-center">
              <Link href="/" className={buttonClasses("primary")}>
                Explore menu
              </Link>
            </div>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {savedOrders.map((ref) => {
              const live = liveByToken[ref.token];
              const orderNumber = live?.order_number ?? ref.orderNumber;
              const type = live?.type ?? ref.type;
              const tableNumber = live?.table_number ?? ref.tableNumber;
              const totalPaise = live?.total_paise ?? ref.totalPaise;
              const when = live?.created_at ?? ref.savedAt;

              return (
                <li key={ref.token}>
                  <Link
                    href={`/order/${encodeURIComponent(ref.token)}`}
                    className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <Card className="flex flex-wrap items-center justify-between gap-3 transition-colors hover:border-primary">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-ink">
                            Order #{orderNumber}
                          </span>
                          <Badge tone="neutral">
                            {type === "dine_in" && tableNumber != null
                              ? `Table ${tableNumber}`
                              : "Pickup"}
                          </Badge>
                          {live ? (
                            <Badge tone={ORDER_STATUS_TONES[live.status]}>
                              {customerOrderStatusLabel(live.status)}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-muted" suppressHydrationWarning>
                          {new Date(when).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-base font-bold tabular-nums text-ink">
                          {formatPaise(totalPaise)}
                        </p>
                        <p className="text-xs font-semibold text-primary">
                          Track order →
                        </p>
                      </div>
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
