"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, Input, cn } from "@/components/ui";
import { formatPaise } from "@/lib/money";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES } from "@/lib/orders/estimate";
import type { StaffOrder } from "@/lib/orders/staffOrders";
import type { StaffTargetStatus } from "@/lib/orders/transitions";
import { playNewOrderChime } from "@/lib/realtime/sound";
import { useLiveQueue } from "@/lib/realtime/useLiveQueue";

type ColumnKey = "new" | "preparing" | "ready" | "completed";

const COLUMNS: readonly { key: ColumnKey; label: string; emptyText: string }[] =
  [
    { key: "new", label: "New", emptyText: "No new orders waiting." },
    {
      key: "preparing",
      label: "Preparing",
      emptyText: "Nothing in the kitchen yet.",
    },
    { key: "ready", label: "Ready", emptyText: "No orders waiting for pickup." },
    {
      key: "completed",
      label: "Completed",
      emptyText: "No completed orders today.",
    },
  ];

function columnForOrder(order: StaffOrder): ColumnKey | null {
  if (order.status === "placed") return "new";
  if (order.status === "accepted" || order.status === "preparing") {
    return "preparing";
  }
  if (order.status === "ready") return "ready";
  if (order.status === "completed") return "completed";
  return null;
}

function formatAge(createdAt: string, nowMs: number | null): string {
  if (nowMs === null) return "Just now";
  const diffMin = Math.max(
    0,
    Math.floor((nowMs - new Date(createdAt).getTime()) / 60000),
  );
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  const remMin = diffMin % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m ago` : `${hrs}h ago`;
}

function paymentBadge(order: StaffOrder): {
  label: string;
  tone: "success" | "warning" | "danger" | "neutral";
} {
  if (order.payment_status === "refund_pending") {
    return { label: "Refund pending", tone: "warning" };
  }
  if (order.payment_status === "refunded") {
    return { label: "Refunded", tone: "neutral" };
  }
  if (order.payment_status === "paid") {
    return {
      label: order.payment_method === "cash" ? "Paid · Cash" : "Paid · Online",
      tone: "success",
    };
  }
  if (order.payment_status === "failed") {
    return { label: "Payment failed", tone: "danger" };
  }
  return { label: "Cash due", tone: "warning" };
}

export function StaffOrdersQueue({
  initialOrders,
  role = "staff",
}: {
  initialOrders: StaffOrder[];
  role?: "owner" | "staff";
}) {
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [activeTab, setActiveTab] = useState<ColumnKey>("new");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [nowMs, setNowMs] = useState<number | null>(null);

  const { orders, connectionState, refresh } = useLiveQueue(
    initialOrders,
    () => {
      if (soundEnabled) {
        playNewOrderChime();
      }
    },
  );

  useEffect(() => {
    const first = setTimeout(() => setNowMs(Date.now()), 0);
    const interval = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, []);

  const grouped = useMemo(() => {
    const map: Record<ColumnKey, StaffOrder[]> = {
      new: [],
      preparing: [],
      ready: [],
      completed: [],
    };
    for (const order of orders) {
      const col = columnForOrder(order);
      if (col) map[col].push(order);
    }
    // Completed newest first for staff lookup convenience; queue FIFO otherwise.
    map.completed.reverse();
    return map;
  }, [orders]);

  const retryableRefunds = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.payment_status === "refund_pending" && order.refund_id === null,
      ),
    [orders],
  );

  async function runStatusMove(
    orderId: string,
    toStatus: StaffTargetStatus,
    reason?: string,
  ) {
    setErrorMsg(null);
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/staff/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toStatus,
          ...(reason !== undefined ? { rejectReason: reason } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(body.error ?? "Couldn't update that order.");
      }
      if (toStatus === "rejected" && res.ok) {
        setRejectingId(null);
        setRejectReason("");
      }
      await refresh();
    } catch {
      setErrorMsg("Network error updating order. Retrying queue refresh.");
    } finally {
      setBusyId(null);
    }
  }

  async function markCashPaid(orderId: string) {
    setErrorMsg(null);
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/staff/orders/${orderId}/mark-paid`, {
        method: "POST",
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(body.error ?? "Couldn't mark order as paid.");
      }
      await refresh();
    } catch {
      setErrorMsg("Network error marking order paid.");
    } finally {
      setBusyId(null);
    }
  }

  async function retryRefund(orderId: string) {
    setErrorMsg(null);
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/owner/orders/${orderId}/retry-refund`, {
        method: "POST",
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(body.error ?? "Couldn't retry refund right now.");
      }
      await refresh();
    } catch {
      setErrorMsg("Network error retrying refund.");
    } finally {
      setBusyId(null);
    }
  }

  function toggleSound() {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        playNewOrderChime();
      }
      return next;
    });
  }

  function renderOrderCard(order: StaffOrder) {
    const isBusy = busyId === order.id;
    const isRejecting = rejectingId === order.id;
    const payment = paymentBadge(order);

    return (
      <Card key={order.id} accent={order.status === "placed"}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-bold tabular-nums text-ink">
              #{order.order_number}
            </span>
            <Badge tone="primary">
              {order.type === "dine_in" && order.table_number != null
                ? `Table ${order.table_number}${order.table_label ? ` · ${order.table_label}` : ""}`
                : "Pickup"}
            </Badge>
            {order.status === "accepted" || order.status === "preparing" ? (
              <Badge tone={ORDER_STATUS_TONES[order.status]}>
                {ORDER_STATUS_LABELS[order.status]}
              </Badge>
            ) : null}
          </div>

          <span className="text-xs font-medium text-muted">
            {formatAge(order.created_at, nowMs)}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">
              {order.customer_name}
            </p>
            <a
              href={`tel:${order.customer_phone}`}
              className="inline-flex min-h-11 items-center text-xs font-semibold text-primary hover:underline"
            >
              Call {order.customer_phone}
            </a>
          </div>
          <div className="text-right">
            <p className="font-bold tabular-nums text-ink">
              {formatPaise(order.total_paise)}
            </p>
            <Badge tone={payment.tone}>{payment.label}</Badge>
          </div>
        </div>

        <ul className="mt-2 divide-y divide-line border-t border-line pt-2 text-sm">
          {order.items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 py-1"
            >
              <span className="text-ink">
                <strong className="tabular-nums">{item.quantity} ×</strong>{" "}
                {item.name_snapshot}
              </span>
              <span className="text-xs tabular-nums text-muted">
                {formatPaise(item.price_paise_snapshot * item.quantity)}
              </span>
            </li>
          ))}
        </ul>

        {isRejecting ? (
          <div className="mt-3 flex flex-col gap-2 rounded-lg border border-danger bg-danger-soft p-3">
            <Input
              label="Reason for rejection"
              name={`reject-reason-${order.id}`}
              maxLength={200}
              placeholder="e.g. Out of cold coffee today"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="danger"
                disabled={isBusy || rejectReason.trim().length === 0}
                onClick={() =>
                  void runStatusMove(order.id, "rejected", rejectReason.trim())
                }
              >
                Confirm reject
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={() => {
                  setRejectingId(null);
                  setRejectReason("");
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {order.status === "placed" ? (
              <>
                <Button
                  type="button"
                  variant="primary"
                  disabled={isBusy}
                  onClick={() => void runStatusMove(order.id, "accepted")}
                >
                  Accept
                </Button>
                <Button
                  type="button"
                  variant="soft"
                  disabled={isBusy}
                  onClick={() => void runStatusMove(order.id, "ready")}
                >
                  Ready now
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => {
                    setRejectingId(order.id);
                    setRejectReason("");
                  }}
                >
                  Reject
                </Button>
              </>
            ) : null}

            {order.status === "accepted" ? (
              <>
                <Button
                  type="button"
                  variant="primary"
                  disabled={isBusy}
                  onClick={() => void runStatusMove(order.id, "preparing")}
                >
                  Start preparing
                </Button>
                <Button
                  type="button"
                  variant="soft"
                  disabled={isBusy}
                  onClick={() => void runStatusMove(order.id, "ready")}
                >
                  Mark ready
                </Button>
              </>
            ) : null}

            {order.status === "preparing" ? (
              <Button
                type="button"
                variant="primary"
                disabled={isBusy}
                onClick={() => void runStatusMove(order.id, "ready")}
              >
                Mark ready
              </Button>
            ) : null}

            {order.status === "ready" ? (
              <Button
                type="button"
                variant="primary"
                disabled={isBusy}
                onClick={() => void runStatusMove(order.id, "completed")}
              >
                Complete
              </Button>
            ) : null}

            {order.payment_method === "cash" &&
            order.payment_status === "unpaid" ? (
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={() => void markCashPaid(order.id)}
              >
                Mark cash paid
              </Button>
            ) : null}
          </div>
        )}
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Queue status bar & sound control */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={connectionState === "realtime" ? "success" : "neutral"}>
            {connectionState === "realtime"
              ? "Live updates"
              : "Auto-refresh · 5s"}
          </Badge>
          <span className="text-xs text-muted">
            {orders.length} {orders.length === 1 ? "order" : "orders"} in view
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={soundEnabled ? "soft" : "outline"}
            onClick={toggleSound}
            aria-pressed={soundEnabled}
          >
            {soundEnabled ? "Sound: On" : "Sound: Off"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => void refresh()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {role === "owner" && retryableRefunds.length > 0 ? (
        <Card className="border-warning bg-warning-soft">
          <div className="flex flex-col gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink">
                Refunds needing retry ({retryableRefunds.length})
              </h2>
              <p className="text-xs text-muted">
                These paid orders were cancelled or rejected, but Razorpay did not
                confirm a refund ID yet.
              </p>
            </div>
            <ul className="flex flex-col gap-2">
              {retryableRefunds.map((order) => (
                <li
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2"
                >
                  <div className="min-w-0 text-sm">
                    <span className="font-bold text-ink">
                      #{order.order_number}
                    </span>{" "}
                    <span className="text-ink">{order.customer_name}</span> ·{" "}
                    <span className="font-semibold tabular-nums text-ink">
                      {formatPaise(order.total_paise)}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busyId === order.id}
                    onClick={() => void retryRefund(order.id)}
                  >
                    {busyId === order.id ? "Retrying..." : "Retry refund"}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-danger bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* Phone tabs (< md) */}
      <div className="grid grid-cols-2 gap-2 md:hidden" role="tablist">
        {COLUMNS.map((col) => {
          const active = activeTab === col.key;
          return (
            <button
              key={col.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(col.key)}
              className={cn(
                "flex min-h-11 items-center justify-between rounded-lg border px-3 text-sm font-semibold transition-colors",
                active
                  ? "border-primary bg-primary-soft text-primary"
                  : "border-line bg-surface text-ink",
              )}
            >
              <span>{col.label}</span>
              <span className="tabular-nums">{grouped[col.key].length}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 md:hidden">
        {grouped[activeTab].length === 0 ? (
          <Card>
            <p className="text-sm text-muted">
              {COLUMNS.find((c) => c.key === activeTab)?.emptyText}
            </p>
          </Card>
        ) : (
          grouped[activeTab].map((order) => renderOrderCard(order))
        )}
      </div>

      {/* Tablet & laptop columns (md+) */}
      <div className="hidden md:grid md:grid-cols-2 md:gap-4 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const list = grouped[col.key];
          return (
            <section
              key={col.key}
              aria-label={col.label}
              className="flex flex-col gap-3"
            >
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2">
                <h2 className="text-sm font-bold text-ink">{col.label}</h2>
                <Badge tone={col.key === "new" && list.length > 0 ? "primary" : "neutral"}>
                  {list.length}
                </Badge>
              </div>

              {list.length === 0 ? (
                <Card>
                  <p className="text-sm text-muted">{col.emptyText}</p>
                </Card>
              ) : (
                <div className="flex flex-col gap-3">
                  {list.map((order) => renderOrderCard(order))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
