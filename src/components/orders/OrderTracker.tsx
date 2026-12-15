"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { Badge, Button, Card, buttonClasses, cn } from "@/components/ui";
import { cartStorageKey, type OrderMode } from "@/lib/cart/cart";
import { formatPaise } from "@/lib/money";
import {
  customerOrderStatusLabel,
  ORDER_STATUS_TONES,
  type OrderStatus,
} from "@/lib/orders/estimate";
import { paymentSecondsRemaining } from "@/lib/orders/expiry";
import type { PublicOrder } from "@/lib/orders/readOrder";
import {
  openRazorpayCheckout,
  type RazorpayClientPayload,
} from "@/lib/payments/checkoutClient";
import { useLiveOrder } from "@/lib/realtime/useLiveOrder";

const TRACKER_STEPS: readonly { key: OrderStatus; label: string }[] = [
  { key: "placed", label: "Sent to café" },
  { key: "accepted", label: "Accepted" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready to pick" },
  { key: "completed", label: "Delivered" },
];

function stepIndexForStatus(status: OrderStatus): number {
  if (status === "placed") return 0;
  if (status === "accepted") return 1;
  if (status === "preparing") return 2;
  if (status === "ready") return 3;
  if (status === "completed") return 4;
  return -1;
}

function statusGuidance(order: PublicOrder): string {
  switch (order.status) {
    case "pending_payment":
      return "Complete online payment within 15 minutes or this order cancels automatically.";
    case "placed":
      return "Your order has reached the café counter. Waiting for staff to accept.";
    case "accepted":
      return "The café has accepted your order and queued it for the kitchen.";
    case "preparing":
      return "Your food and drinks are being prepared right now.";
    case "ready":
      return order.type === "dine_in"
        ? `Order #${order.order_number} is ready! Collect from the counter or watch for staff.`
        : `Order #${order.order_number} is ready! Show this screen at the pickup counter.`;
    case "completed":
      return "Order delivered. Thanks for ordering!";
    case "rejected": {
      const reason = order.reject_reason
        ? `Café couldn't take this order: ${order.reject_reason}`
        : "The café had to decline this order.";
      if (order.payment_status === "refund_pending") {
        return `${reason} Refund started to your original payment method.`;
      }
      if (order.payment_status === "refunded") {
        return `${reason} Refund completed.`;
      }
      return reason;
    }
    case "cancelled":
      if (order.payment_status === "refund_pending") {
        return "This order was cancelled. Your refund is in progress.";
      }
      if (order.payment_status === "refunded") {
        return "This order was cancelled and your payment has been refunded.";
      }
      return "This order was cancelled.";
  }
}

function paymentDisplayText(order: PublicOrder): string {
  if (order.payment_status === "refund_pending") return "Refund pending";
  if (order.payment_status === "refunded") return "Refunded";
  if (order.payment_status === "paid") {
    return order.payment_method === "cash" ? "Paid at counter" : "Paid online";
  }
  if (order.payment_status === "failed") return "Payment failed";
  return order.payment_method === "cash"
    ? "Pay at counter"
    : "Payment pending";
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function OrderTracker({ initialOrder }: { initialOrder: PublicOrder }) {
  const router = useRouter();
  const { order, connectionState, refresh } = useLiveOrder(initialOrder);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  useEffect(() => {
    if (order.status !== "pending_payment") return;
    let expiredRequested = false;
    const tick = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (
        !expiredRequested &&
        paymentSecondsRemaining(order.created_at, new Date(now)) === 0
      ) {
        expiredRequested = true;
        void refresh();
      }
    }, 1000);
    return () => clearInterval(tick);
  }, [order.status, order.created_at, refresh]);

  const cafeTitle = order.cafe?.name ?? "TableTap";
  const menuHref =
    order.type === "dine_in" && order.table_number != null
      ? `/t/${order.table_number}`
      : "/";
  const activeStep = stepIndexForStatus(order.status);
  const showProgress = activeStep >= 0;
  const showEstimate =
    order.estimated_minutes != null &&
    (order.status === "placed" ||
      order.status === "accepted" ||
      order.status === "preparing");

  const countdownSeconds =
    order.status === "pending_payment"
      ? nowMs === null
        ? (order.payment_seconds_remaining ?? 0)
        : paymentSecondsRemaining(order.created_at, new Date(nowMs))
      : null;

  const canPayNow =
    order.status === "pending_payment" &&
    countdownSeconds !== null &&
    countdownSeconds > 0;

  async function handlePayNow() {
    setPaymentError(null);
    setPaymentBusy(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.token)}/retry-payment`,
        { method: "POST" },
      );
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        razorpay?: RazorpayClientPayload;
      };

      if (!res.ok || !body.razorpay) {
        setPaymentError(body.error ?? "Couldn't open online payment.");
        await refresh();
        setPaymentBusy(false);
        return;
      }

      const opened = await openRazorpayCheckout({
        razorpay: body.razorpay,
        cafeName: cafeTitle,
        orderNumber: order.order_number,
        prefill: { name: order.customer_name },
        onSuccess: async (rzpResponse) => {
          const verifyRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              token: order.token,
              ...rzpResponse,
            }),
          });
          if (!verifyRes.ok) {
            const vBody = (await verifyRes.json().catch(() => ({}))) as {
              error?: string;
            };
            setPaymentError(
              vBody.error ?? "Payment verification failed. Refreshing status...",
            );
          }
          await refresh();
          setPaymentBusy(false);
        },
        onDismiss: () => {
          setPaymentBusy(false);
        },
        onFailed: () => {
          setPaymentError("Payment wasn't completed. You can retry while time remains.");
          void refresh();
          setPaymentBusy(false);
        },
      });

      if (!opened) {
        setPaymentError("Couldn't load Razorpay Checkout. Check your connection and try again.");
        setPaymentBusy(false);
      }
    } catch {
      setPaymentError("Network error opening payment. Please try again.");
      setPaymentBusy(false);
    }
  }

  function handleReorderSameItems() {
    const mode: OrderMode =
      order.type === "dine_in" && order.table_number != null
        ? { type: "dine_in", tableNumber: order.table_number }
        : { type: "pickup" };
    const checkoutHref =
      mode.type === "pickup"
        ? "/checkout?mode=pickup"
        : `/checkout?mode=dine_in&table=${mode.tableNumber}`;

    try {
      const seedItems = order.items
        .filter((item): item is typeof item & { menu_item_id: string } =>
          Boolean(item.menu_item_id),
        )
        .map((item) => ({
          menuItemId: item.menu_item_id,
          name: item.name_snapshot,
          pricePaise: item.price_paise_snapshot,
          isVeg: true,
          quantity: item.quantity,
        }));
      window.localStorage.setItem(
        cartStorageKey(mode),
        JSON.stringify(seedItems),
      );
    } catch {
      // Ignore storage errors; user can still browse from checkout/menu.
    }
    router.push(checkoutHref);
  }

  return (
    <div className="flex min-h-full flex-1 flex-col bg-page">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-16 w-full max-w-3xl items-center justify-between gap-3 px-4 py-2">
          <div className="flex min-w-0 items-center gap-3">
            {order.cafe?.logo_path ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/media/${order.cafe.logo_path}`}
                alt={cafeTitle}
                width={36}
                height={36}
                className="size-9 shrink-0 rounded-lg border border-line object-cover"
              />
            ) : (
              <Logo className="shrink-0" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-bold text-ink">
                  {cafeTitle}
                </h1>
                <Badge tone="primary">
                  {order.type === "dine_in" && order.table_number != null
                    ? `Table ${order.table_number}${order.table_label ? ` · ${order.table_label}` : ""}`
                    : "Pickup"}
                </Badge>
              </div>
              <p className="text-xs text-muted">Order #{order.order_number}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/orders"
              className={buttonClasses("outline")}
            >
              My orders
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-6">
        {/* Live status hero card */}
        <Card accent>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={ORDER_STATUS_TONES[order.status]}>
                {customerOrderStatusLabel(order.status)}
              </Badge>
              {connectionState !== "done" ? (
                <span className="text-xs text-muted">
                  {connectionState === "realtime"
                    ? "Live updates on"
                    : "Auto-refreshing every 5s"}
                </span>
              ) : null}
            </div>

            {connectionState !== "done" ? (
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={() => void refresh()}
              >
                Refresh
              </Button>
            ) : null}
          </div>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <p className="text-2xl font-bold tracking-tight text-ink">
                Order #{order.order_number}
              </p>
              <p className="mt-1 text-sm text-muted">
                {statusGuidance(order)}
              </p>
            </div>

            {showEstimate ? (
              <div className="rounded-xl border border-line bg-page px-4 py-2.5 text-right">
                <p className="text-xs font-medium text-muted">Estimated wait</p>
                <p className="text-lg font-bold tabular-nums text-ink">
                  ~{order.estimated_minutes} min
                </p>
              </div>
            ) : null}

            {countdownSeconds !== null ? (
              <div className="rounded-xl border border-warning bg-warning-soft px-4 py-2.5 text-right">
                <p className="text-xs font-medium text-ink">Payment window</p>
                <p
                  className="text-lg font-bold tabular-nums text-ink"
                  suppressHydrationWarning
                >
                  {formatCountdown(countdownSeconds)}
                </p>
              </div>
            ) : null}
          </div>

          {showProgress ? (
            <ol
              aria-label="Order progress"
              className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5"
            >
              {TRACKER_STEPS.map((step, index) => {
                const reached = index <= activeStep;
                const current = index === activeStep;
                return (
                  <li
                    key={step.key}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-xs font-semibold",
                      current
                        ? "border-primary bg-primary-soft text-primary"
                        : reached
                          ? "border-success bg-success-soft text-success"
                          : "border-line bg-page text-muted",
                    )}
                  >
                    <span className="block text-[11px] opacity-80">
                      Step {index + 1}
                    </span>
                    <span>{step.label}</span>
                  </li>
                );
              })}
            </ol>
          ) : null}

          {canPayNow ? (
            <div className="mt-4 flex flex-col gap-2">
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={paymentBusy}
                onClick={() => void handlePayNow()}
              >
                {paymentBusy
                  ? "Opening payment..."
                  : `Pay now · ${formatPaise(order.total_paise)}`}
              </Button>
            </div>
          ) : null}

          {order.status === "cancelled" && order.payment_method === "online" ? (
            <div className="mt-4">
              <Button
                type="button"
                variant="primary"
                onClick={handleReorderSameItems}
              >
                Start a new order with the same items
              </Button>
            </div>
          ) : null}

          {paymentError ? (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-danger bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
            >
              {paymentError}
            </div>
          ) : null}
        </Card>

        {/* Bill & items card */}
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="text-base font-bold text-ink">Order summary</h2>
              <p className="text-xs text-muted">
                For {order.customer_name} ·{" "}
                <span suppressHydrationWarning>
                  {new Date(order.created_at).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </p>
            </div>
            <Badge
              tone={
                order.payment_status === "paid"
                  ? "success"
                  : order.payment_status === "failed"
                    ? "danger"
                    : "neutral"
              }
            >
              {paymentDisplayText(order)}
            </Badge>
          </div>

          <ul className="divide-y divide-line">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 py-3 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-semibold tabular-nums text-ink">
                    {item.quantity} ×{" "}
                  </span>
                  <span className="font-medium text-ink">
                    {item.name_snapshot}
                  </span>
                </div>
                <span className="shrink-0 font-semibold tabular-nums text-ink">
                  {formatPaise(item.price_paise_snapshot * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-2 flex items-center justify-between border-t border-line pt-3 text-base font-bold text-ink">
            <span>Total</span>
            <span className="tabular-nums">{formatPaise(order.total_paise)}</span>
          </div>
        </Card>

        <div className="flex flex-wrap gap-3">
          <Link href={menuHref} className={buttonClasses("primary")}>
            Order more
          </Link>
          <Link
            href="/orders"
            className={buttonClasses("outline")}
          >
            View my orders
          </Link>
        </div>
      </main>
    </div>
  );
}
