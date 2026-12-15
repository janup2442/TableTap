"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Logo } from "@/components/Logo";
import {
  Badge,
  Button,
  Card,
  Input,
  Stepper,
  VegMark,
  buttonClasses,
  cn,
} from "@/components/ui";
import {
  cartItemCount,
  cartTotalPaise,
  MAX_ITEM_QUANTITY,
  type OrderMode,
} from "@/lib/cart/cart";
import { useCart } from "@/lib/cart/useCart";
import type { PublicCafe, PublicMenuItem, PublicTable } from "@/lib/menu/public";
import { formatPaise } from "@/lib/money";
import { saveMyOrderToStorage } from "@/lib/orders/myOrdersStorage";
import {
  openRazorpayCheckout,
  type RazorpayClientPayload,
} from "@/lib/payments/checkoutClient";
import { INDIAN_MOBILE_REGEX } from "@/lib/validation/orders";

export function CheckoutForm({
  mode,
  cafe,
  table,
  items,
  menuUnavailable = false,
}: {
  mode: OrderMode;
  cafe: PublicCafe | null;
  table: PublicTable | null;
  items: PublicMenuItem[];
  menuUnavailable?: boolean;
}) {
  const router = useRouter();
  const { items: cartItems, setQuantity, clearCart } = useCart(mode, items);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "online">(
    mode.type === "pickup" ? "online" : "cash",
  );
  const [website, setWebsite] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    phone?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const menuHref =
    mode.type === "pickup" ? "/" : `/t/${mode.tableNumber}`;
  const cafeTitle = cafe?.name ?? "TableTap";
  const totalCount = cartItemCount(cartItems);
  const totalPaise = cartTotalPaise(cartItems);
  const acceptingOrders = cafe?.accepting_orders ?? false;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = customerName.trim();
    const trimmedPhone = customerPhone.trim();
    const nextErrors: { name?: string; phone?: string } = {};

    if (trimmedName.length < 2 || trimmedName.length > 60) {
      nextErrors.name = "Enter your name (2 to 60 characters).";
    }
    if (!INDIAN_MOBILE_REGEX.test(trimmedPhone)) {
      nextErrors.phone = "Enter a valid 10-digit Indian mobile number.";
    }

    if (nextErrors.name || nextErrors.phone) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});

    if (cartItems.length === 0) {
      setSubmitError("Add at least one item before placing your order.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: mode.type,
          tableNumber: mode.type === "dine_in" ? mode.tableNumber : null,
          paymentMethod: mode.type === "pickup" ? "online" : paymentMethod,
          customerName: trimmedName,
          customerPhone: trimmedPhone,
          items: cartItems.map((item) => ({
            menuItemId: item.menuItemId,
            quantity: item.quantity,
          })),
          website,
        }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        token?: string;
        orderNumber?: number;
        totalPaise?: number;
        razorpay?: RazorpayClientPayload;
      };

      if (!res.ok || !body.token) {
        setSubmitError(
          body.error ?? "Couldn't place your order. Please check and try again.",
        );
        setSubmitting(false);
        return;
      }

      const orderToken = body.token;
      const orderNum = body.orderNumber ?? 1;

      saveMyOrderToStorage({
        token: orderToken,
        orderNumber: orderNum,
        type: mode.type,
        tableNumber: mode.type === "dine_in" ? mode.tableNumber : null,
        totalPaise: body.totalPaise ?? totalPaise,
        savedAt: new Date().toISOString(),
      });

      clearCart();

      if (body.razorpay) {
        const orderUrl = `/order/${encodeURIComponent(orderToken)}`;
        const opened = await openRazorpayCheckout({
          razorpay: body.razorpay,
          cafeName: cafeTitle,
          orderNumber: orderNum,
          prefill: { name: trimmedName, contact: trimmedPhone },
          onSuccess: async (rzpResponse) => {
            await fetch("/api/payments/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                token: orderToken,
                ...rzpResponse,
              }),
            }).catch(() => undefined);
            router.push(orderUrl);
          },
          onDismiss: () => {
            router.push(orderUrl);
          },
          onFailed: () => {
            router.push(orderUrl);
          },
        });

        if (!opened) {
          router.push(orderUrl);
        }
        return;
      }

      router.push(`/order/${encodeURIComponent(orderToken)}`);
    } catch {
      setSubmitError("Network error while placing order. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-full flex-1 flex-col bg-page">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-16 w-full max-w-5xl items-center justify-between gap-3 px-4 py-2">
          <div className="flex min-w-0 items-center gap-3">
            {cafe?.logo_path ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/media/${cafe.logo_path}`}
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
                  {table
                    ? `Table ${table.number}${table.label ? ` · ${table.label}` : ""}`
                    : "Pickup"}
                </Badge>
              </div>
              <p className="text-xs text-muted">Checkout</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={menuHref}
              className={buttonClasses("ghost")}
            >
              Menu
            </Link>
            <Link
              href="/orders"
              className={buttonClasses("outline")}
            >
              My orders
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {menuUnavailable ? (
          <Card className="mb-4 border-warning bg-warning-soft">
            <p className="text-sm font-medium text-ink">
              Menu details are temporarily unavailable. Check your connection or
              return to the menu.
            </p>
          </Card>
        ) : null}

        {cafe && !acceptingOrders ? (
          <Card className="mb-4 border-warning bg-warning-soft">
            <p className="text-sm font-medium text-ink">
              This café is paused right now and isn&apos;t accepting new orders.
            </p>
          </Card>
        ) : null}

        {cartItems.length === 0 ? (
          <Card className="mx-auto max-w-lg text-center">
            <h2 className="text-lg font-bold text-ink">Your cart is empty</h2>
            <p className="mt-1 text-sm text-muted">
              Add items from the menu before checking out.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href={menuHref} className={buttonClasses("primary")}>
                Browse menu
              </Link>
              <Link href="/orders" className={buttonClasses("outline")}>
                My orders
              </Link>
            </div>
          </Card>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start"
          >
            {/* Hidden honeypot field for bot filtering (FR-16) */}
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="checkout-website">Website</label>
              <input
                id="checkout-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-5">
              {/* Items review card */}
              <Card>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-ink">
                    Your items ({totalCount})
                  </h2>
                  <Link
                    href={menuHref}
                    className="text-sm font-semibold text-primary hover:underline"
                  >
                    Add more
                  </Link>
                </div>

                <ul className="divide-y divide-line">
                  {cartItems.map((item) => (
                    <li
                      key={item.menuItemId}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <VegMark veg={item.isVeg} className="mt-1 shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">
                            {item.name}
                          </p>
                          <p className="text-xs text-muted">
                            {formatPaise(item.pricePaise)} each
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <Stepper
                          itemName={item.name}
                          quantity={item.quantity}
                          max={MAX_ITEM_QUANTITY}
                          onChange={(qty) => setQuantity(item, qty)}
                        />
                        <span className="w-16 text-right text-sm font-semibold tabular-nums text-ink">
                          {formatPaise(item.pricePaise * item.quantity)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>

              {/* Customer details card */}
              <Card>
                <h2 className="mb-3 text-base font-bold text-ink">
                  Your details
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Your name"
                    name="customerName"
                    type="text"
                    required
                    maxLength={60}
                    autoComplete="name"
                    placeholder="e.g. Aarav"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    error={fieldErrors.name}
                  />
                  <Input
                    label="Mobile number"
                    name="customerPhone"
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    autoComplete="tel-national"
                    placeholder="10-digit mobile"
                    hint="Used only if the café needs to reach you about this order."
                    value={customerPhone}
                    onChange={(e) =>
                      setCustomerPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    error={fieldErrors.phone}
                  />
                </div>
              </Card>

              {/* Payment choice card */}
              <Card>
                <h2 className="mb-3 text-base font-bold text-ink">
                  Payment method
                </h2>

                {mode.type === "dine_in" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("cash")}
                      aria-pressed={paymentMethod === "cash"}
                      className={cn(
                        "flex min-h-14 flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition-colors",
                        paymentMethod === "cash"
                          ? "border-primary bg-primary-soft text-ink"
                          : "border-line bg-page text-ink hover:bg-surface",
                      )}
                    >
                      <span className="text-sm font-semibold">
                        Pay at counter
                      </span>
                      <span className="text-xs text-muted">
                        Cash or UPI at the counter when you pick up or leave
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod("online")}
                      aria-pressed={paymentMethod === "online"}
                      className={cn(
                        "flex min-h-14 flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition-colors",
                        paymentMethod === "online"
                          ? "border-primary bg-primary-soft text-ink"
                          : "border-line bg-page text-ink hover:bg-surface",
                      )}
                    >
                      <span className="text-sm font-semibold">Pay online</span>
                      <span className="text-xs text-muted">
                        UPI, cards &amp; wallets via Razorpay
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-primary bg-primary-soft px-4 py-3">
                    <p className="text-sm font-semibold text-ink">
                      Pay online
                    </p>
                    <p className="text-xs text-muted">
                      Pickup orders are paid online before the kitchen starts
                      preparing them.
                    </p>
                  </div>
                )}
              </Card>
            </div>

            {/* Bill summary panel */}
            <aside className="lg:sticky lg:top-6">
              <Card accent>
                <h2 className="text-base font-bold text-ink">Total bill</h2>
                <div className="mt-3 flex flex-col gap-2 text-sm">
                  <div className="flex items-center justify-between text-muted">
                    <span>
                      Items ({totalCount})
                    </span>
                    <span className="tabular-nums">{formatPaise(totalPaise)}</span>
                  </div>
                  <div className="flex items-center justify-between border-t border-line pt-2 text-base font-bold text-ink">
                    <span>Total payable</span>
                    <span className="tabular-nums">{formatPaise(totalPaise)}</span>
                  </div>
                </div>

                {submitError ? (
                  <div
                    role="alert"
                    className="mt-3 rounded-lg border border-danger bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
                  >
                    {submitError}
                  </div>
                ) : null}

                <Button
                  type="submit"
                  size="lg"
                  className="mt-4 w-full"
                  disabled={submitting || (cafe !== null && !acceptingOrders)}
                >
                  {submitting
                    ? "Placing order..."
                    : mode.type === "dine_in" && paymentMethod === "cash"
                      ? `Place order · ${formatPaise(totalPaise)}`
                      : `Place & continue · ${formatPaise(totalPaise)}`}
                </Button>
              </Card>
            </aside>
          </form>
        )}
      </main>
    </div>
  );
}
