"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Logo } from "@/components/Logo";
import { Badge, Button, Card, Sheet, Stepper, VegMark, buttonClasses, cn } from "@/components/ui";
import { cartItemCount, cartTotalPaise, MAX_ITEM_QUANTITY, type OrderMode } from "@/lib/cart/cart";
import { useCart } from "@/lib/cart/useCart";
import type { PublicCafe, PublicCategory, PublicMenuItem, PublicTable } from "@/lib/menu/public";
import { formatPaise } from "@/lib/money";

export function PublicMenuView({
  mode,
  cafe,
  table,
  categories,
  items,
}: {
  mode: OrderMode;
  cafe: PublicCafe | null;
  table: PublicTable | null;
  categories: PublicCategory[];
  items: PublicMenuItem[];
}) {
  const [vegOnly, setVegOnly] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState<string>(categories[0]?.id ?? "");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [cartOpen, setCartOpen] = useState(false);

  const { items: cartItems, setQuantity, clearCart } = useCart(mode, items);

  const quantityById = useMemo(
    () => new Map(cartItems.map((c) => [c.menuItemId, c.quantity])),
    [cartItems],
  );

  const filteredCategories = useMemo(() => {
    return categories
      .map((cat) => ({
        ...cat,
        items: items.filter(
          (item) => item.category_id === cat.id && (!vegOnly || item.is_veg),
        ),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, items, vegOnly]);

  const totalCount = cartItemCount(cartItems);
  const totalPaise = cartTotalPaise(cartItems);
  const acceptingOrders = cafe?.accepting_orders ?? false;

  const checkoutHref =
    mode.type === "pickup"
      ? "/checkout?mode=pickup"
      : `/checkout?mode=dine_in&table=${mode.tableNumber}`;

  function jumpToCategory(categoryId: string) {
    setActiveCategoryId(categoryId);
    const el = document.getElementById(`cat-${categoryId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function toggleExpanded(itemId: string) {
    setExpandedIds((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  }

  const cafeTitle = cafe?.name ?? "TableTap";

  return (
    <div className="flex min-h-full flex-1 flex-col bg-page">
      {/* Top header */}
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 py-2">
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
                <h1 className="truncate text-lg font-bold text-ink sm:text-xl">
                  {cafeTitle}
                </h1>
                <Badge tone="primary">
                  {table
                    ? `Table ${table.number}${table.label ? ` · ${table.label}` : ""}`
                    : "Pickup"}
                </Badge>
              </div>
              {cafe?.address ? (
                <p className="truncate text-xs text-muted">{cafe.address}</p>
              ) : null}
            </div>
          </div>

          <Link
            href="/orders"
            className={buttonClasses("ghost", "md", "shrink-0 px-3 text-xs sm:text-sm")}
          >
            My orders
          </Link>
        </div>
      </header>

      {/* Mobile & tablet sticky category chips + Veg only toggle */}
      {categories.length > 0 ? (
        <div className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur-xs lg:hidden">
          <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-2">
            <button
              type="button"
              aria-pressed={vegOnly}
              onClick={() => setVegOnly((v) => !v)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
                vegOnly
                  ? "border-veg bg-success-soft text-veg"
                  : "border-line bg-surface text-ink",
              )}
            >
              <VegMark veg />
              <span>Veg only</span>
            </button>

            <div
              role="navigation"
              aria-label="Menu categories"
              className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-0.5"
            >
              {filteredCategories.map((cat) => {
                const active = activeCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => jumpToCategory(cat.id)}
                    className={cn(
                      "min-h-11 shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors",
                      active
                        ? "bg-primary-soft text-primary"
                        : "bg-page text-ink hover:bg-primary-soft/50",
                    )}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Main content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-28 lg:pb-10">
        {cafe && !acceptingOrders ? (
          <Card accent className="mb-5 bg-warning-soft/60">
            <p className="text-sm font-semibold text-ink">
              Orders are currently paused
            </p>
            <p className="mt-0.5 text-sm text-muted">
              You can browse the menu now, and ordering will reopen shortly.
            </p>
          </Card>
        ) : null}

        {!cafe || items.length === 0 ? (
          <Card accent className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold text-ink">Menu coming soon</h2>
            <p className="text-sm text-muted">
              The café is setting up its menu. Please check back shortly.
            </p>
          </Card>
        ) : (
          <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)_320px] lg:items-start lg:gap-6">
            {/* Laptop left column: Veg toggle + vertical category list */}
            <aside className="hidden lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-3">
              <button
                type="button"
                aria-pressed={vegOnly}
                onClick={() => setVegOnly((v) => !v)}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors",
                  vegOnly
                    ? "border-veg bg-success-soft text-veg"
                    : "border-line bg-surface text-ink hover:bg-page",
                )}
              >
                <VegMark veg />
                <span>Veg only</span>
              </button>

              <Card className="p-2">
                <nav aria-label="Menu categories" className="flex flex-col gap-1">
                  {filteredCategories.map((cat) => {
                    const active = activeCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => jumpToCategory(cat.id)}
                        className={cn(
                          "flex min-h-11 items-center justify-between rounded-lg px-3 text-left text-sm transition-colors",
                          active
                            ? "bg-primary-soft font-semibold text-primary"
                            : "font-medium text-ink hover:bg-page",
                        )}
                      >
                        <span className="truncate">{cat.name}</span>
                        <span className="text-xs text-muted">{cat.items.length}</span>
                      </button>
                    );
                  })}
                </nav>
              </Card>
            </aside>

            {/* Middle column: Category sections + HungerBox-style item rows */}
            <div className="flex min-w-0 flex-col gap-5">
              {filteredCategories.length === 0 ? (
                <Card>
                  <p className="text-sm text-muted">
                    No vegetarian items match your filter. Turn off &ldquo;Veg only&rdquo; to
                    see the full menu.
                  </p>
                </Card>
              ) : (
                filteredCategories.map((cat) => (
                  <section
                    key={cat.id}
                    id={`cat-${cat.id}`}
                    className="scroll-mt-20 lg:scroll-mt-6"
                  >
                    <h2 className="mb-2.5 text-lg font-bold text-ink">{cat.name}</h2>
                    <Card className="divide-y divide-line p-0">
                      {cat.items.map((item) => {
                        const qty = quantityById.get(item.id) ?? 0;
                        const expanded = Boolean(expandedIds[item.id]);
                        const cartPayload = {
                          menuItemId: item.id,
                          name: item.name,
                          pricePaise: item.price_paise,
                          isVeg: item.is_veg,
                        };

                        return (
                          <div
                            key={item.id}
                            className={cn(
                              "flex items-start justify-between gap-4 p-4",
                              !item.available && "opacity-60",
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <VegMark veg={item.is_veg} />
                                <h3 className="text-base font-semibold text-ink">
                                  {item.name}
                                </h3>
                              </div>

                              <p className="mt-1 text-base font-bold text-primary">
                                {formatPaise(item.price_paise)}
                              </p>

                              {item.description ? (
                                <div className="mt-1">
                                  <p
                                    className={cn(
                                      "text-sm text-muted",
                                      !expanded && "line-clamp-1",
                                    )}
                                  >
                                    {item.description}
                                  </p>
                                  {item.description.length > 48 ? (
                                    <button
                                      type="button"
                                      onClick={() => toggleExpanded(item.id)}
                                      className="mt-0.5 text-xs font-semibold text-primary underline"
                                    >
                                      {expanded ? "less" : "more"}
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}

                              {!item.available ? (
                                <Badge tone="neutral" className="mt-2">
                                  Unavailable
                                </Badge>
                              ) : null}
                            </div>

                            {/* Photo + overlapping Add/Stepper */}
                            <div className="flex shrink-0 flex-col items-center">
                              {item.image_path ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={`/media/${item.image_path}`}
                                  alt={item.name}
                                  width={96}
                                  height={96}
                                  className="size-24 rounded-xl border border-line object-cover"
                                />
                              ) : null}

                              {item.available ? (
                                <div className={item.image_path ? "-mt-4 relative z-10" : ""}>
                                  <Stepper
                                    itemName={item.name}
                                    quantity={qty}
                                    max={MAX_ITEM_QUANTITY}
                                    onChange={(next) => setQuantity(cartPayload, next)}
                                  />
                                </div>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </Card>
                  </section>
                ))
              )}
            </div>

            {/* Laptop right column: sticky cart summary */}
            <aside className="hidden lg:block">
              <Card className="sticky top-6 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-ink">Your cart</h2>
                  {totalCount > 0 ? (
                    <Badge tone="primary">
                      {totalCount} {totalCount === 1 ? "item" : "items"}
                    </Badge>
                  ) : null}
                </div>

                {cartItems.length === 0 ? (
                  <p className="text-sm text-muted">
                    Add items from the menu to start your{" "}
                    {mode.type === "pickup" ? "pickup" : `Table ${mode.tableNumber}`} order.
                  </p>
                ) : (
                  <>
                    <ul className="flex flex-col divide-y divide-line">
                      {cartItems.map((entry) => (
                        <li
                          key={entry.menuItemId}
                          className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <VegMark veg={entry.isVeg} />
                              <span className="truncate text-sm font-medium text-ink">
                                {entry.name}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs font-semibold text-primary">
                              {formatPaise(entry.pricePaise * entry.quantity)}
                            </p>
                          </div>

                          <Stepper
                            itemName={entry.name}
                            quantity={entry.quantity}
                            max={MAX_ITEM_QUANTITY}
                            onChange={(next) =>
                              setQuantity(
                                {
                                  menuItemId: entry.menuItemId,
                                  name: entry.name,
                                  pricePaise: entry.pricePaise,
                                  isVeg: entry.isVeg,
                                },
                                next,
                              )
                            }
                          />
                        </li>
                      ))}
                    </ul>

                    <div className="flex items-center justify-between border-t border-line pt-3">
                      <span className="text-sm font-semibold text-ink">Total bill</span>
                      <span className="text-lg font-bold text-primary">
                        {formatPaise(totalPaise)}
                      </span>
                    </div>

                    {acceptingOrders ? (
                      <Link
                        href={checkoutHref}
                        className={buttonClasses("primary", "lg", "w-full")}
                      >
                        View cart &amp; checkout
                      </Link>
                    ) : (
                      <Button type="button" size="lg" disabled className="w-full">
                        Orders paused
                      </Button>
                    )}

                    <Button type="button" variant="ghost" onClick={clearCart} className="w-full">
                      Clear cart
                    </Button>
                  </>
                )}
              </Card>
            </aside>
          </div>
        )}
      </main>

      {/* Mobile sticky bottom cart bar */}
      {totalCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 py-3 shadow-lg lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted">
                {totalCount} {totalCount === 1 ? "item" : "items"}
              </p>
              <p className="text-base font-bold text-primary">{formatPaise(totalPaise)}</p>
            </div>
            <Button type="button" size="lg" onClick={() => setCartOpen(true)}>
              View cart
            </Button>
          </div>
        </div>
      ) : null}

      {/* Mobile cart drawer */}
      <Sheet open={cartOpen} onClose={() => setCartOpen(false)} title="Your cart">
        {cartItems.length === 0 ? (
          <p className="text-sm text-muted">Your cart is empty.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <ul className="flex flex-col divide-y divide-line">
              {cartItems.map((entry) => (
                <li
                  key={entry.menuItemId}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <VegMark veg={entry.isVeg} />
                      <span className="truncate text-sm font-semibold text-ink">
                        {entry.name}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-primary">
                      {formatPaise(entry.pricePaise * entry.quantity)}
                    </p>
                  </div>

                  <Stepper
                    itemName={entry.name}
                    quantity={entry.quantity}
                    max={MAX_ITEM_QUANTITY}
                    onChange={(next) =>
                      setQuantity(
                        {
                          menuItemId: entry.menuItemId,
                          name: entry.name,
                          pricePaise: entry.pricePaise,
                          isVeg: entry.isVeg,
                        },
                        next,
                      )
                    }
                  />
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between border-t border-line pt-3">
              <span className="text-base font-semibold text-ink">Total bill</span>
              <span className="text-lg font-bold text-primary">
                {formatPaise(totalPaise)}
              </span>
            </div>

            {acceptingOrders ? (
              <Link
                href={checkoutHref}
                className={buttonClasses("primary", "lg", "w-full")}
              >
                Proceed to checkout
              </Link>
            ) : (
              <Button type="button" size="lg" disabled className="w-full">
                Orders paused
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                clearCart();
                setCartOpen(false);
              }}
              className="w-full"
            >
              Clear cart
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  );
}
