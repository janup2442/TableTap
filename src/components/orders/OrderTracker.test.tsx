import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicOrder } from "@/lib/orders/readOrder";

afterEach(() => {
  cleanup();
});

vi.mock("@/lib/realtime/useLiveOrder", () => ({
  useLiveOrder: (initialOrder: PublicOrder) => ({
    order: initialOrder,
    connectionState: "polling" as const,
    refresh: vi.fn(),
  }),
}));

import { OrderTracker } from "./OrderTracker";

function buildOrder(overrides: Partial<PublicOrder> = {}): PublicOrder {
  return {
    id: "ord-1",
    token: "a".repeat(43),
    order_number: 5,
    order_date: "2026-12-15",
    type: "pickup",
    table_number: null,
    table_label: null,
    customer_name: "Aarav",
    status: "pending_payment",
    payment_method: "online",
    payment_status: "unpaid",
    total_paise: 9900,
    estimated_minutes: null,
    payment_seconds_remaining: 720,
    reject_reason: null,
    placed_at: null,
    ready_at: null,
    completed_at: null,
    created_at: new Date(Date.now() - 180 * 1000).toISOString(),
    items: [
      {
        id: "oi-1",
        menu_item_id: "mi-1",
        name_snapshot: "Peri Peri Fries",
        price_paise_snapshot: 9900,
        quantity: 1,
      },
    ],
    cafe: {
      name: "Chai Sahi",
      address: "Navi Mumbai",
      phone: "8888888888",
      logo_path: null,
    },
    ...overrides,
  };
}

describe("OrderTracker", () => {
  it("renders the server remaining payment seconds immediately instead of resetting to 15:00", () => {
    render(<OrderTracker initialOrder={buildOrder({ payment_seconds_remaining: 720 })} />);
    expect(screen.getByText("12:00")).toBeTruthy();
    expect(screen.queryByText("15:00")).toBeNull();
  });

  it("shows wait estimate while active and hides it when ready", () => {
    const { rerender } = render(
      <OrderTracker
        initialOrder={buildOrder({
          type: "dine_in",
          table_number: 1,
          status: "placed",
          payment_method: "cash",
          estimated_minutes: 14,
          payment_seconds_remaining: null,
        })}
      />,
    );
    expect(screen.getByText("~14 min")).toBeTruthy();

    rerender(
      <OrderTracker
        initialOrder={buildOrder({
          type: "dine_in",
          table_number: 1,
          status: "ready",
          payment_method: "cash",
          estimated_minutes: null,
          payment_seconds_remaining: null,
        })}
      />,
    );
    expect(screen.queryByText(/~.*min/)).toBeNull();
  });
});
