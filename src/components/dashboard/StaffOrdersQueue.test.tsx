import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StaffOrder } from "@/lib/orders/staffOrders";

afterEach(() => {
  cleanup();
});

vi.mock("@/lib/realtime/useLiveQueue", () => ({
  useLiveQueue: (initialOrders: StaffOrder[]) => ({
    orders: initialOrders,
    setOrders: vi.fn(),
    connectionState: "polling" as const,
    refresh: vi.fn(),
  }),
}));

import { StaffOrdersQueue } from "./StaffOrdersQueue";

const SAMPLE_ORDERS: StaffOrder[] = [
  {
    id: "ord-new",
    order_number: 1,
    order_date: "2026-12-15",
    type: "dine_in",
    table_number: 2,
    table_label: "Window",
    customer_name: "Aarav",
    customer_phone: "9876543210",
    status: "placed",
    payment_method: "cash",
    payment_status: "unpaid",
    total_paise: 9900,
    refund_id: null,
    reject_reason: null,
    placed_at: "2026-12-15T07:00:00.000Z",
    ready_at: null,
    completed_at: null,
    created_at: "2026-12-15T07:00:00.000Z",
    items: [
      {
        id: "oi-1",
        name_snapshot: "Peri Peri Fries",
        price_paise_snapshot: 9900,
        quantity: 1,
      },
    ],
  },
  {
    id: "ord-ready",
    order_number: 2,
    order_date: "2026-12-15",
    type: "pickup",
    table_number: null,
    table_label: null,
    customer_name: "Meera",
    customer_phone: "8123456789",
    status: "ready",
    payment_method: "online",
    payment_status: "paid",
    total_paise: 6000,
    refund_id: null,
    reject_reason: null,
    placed_at: "2026-12-15T07:01:00.000Z",
    ready_at: "2026-12-15T07:05:00.000Z",
    completed_at: null,
    created_at: "2026-12-15T07:01:00.000Z",
    items: [
      {
        id: "oi-2",
        name_snapshot: "Filter Coffee",
        price_paise_snapshot: 3000,
        quantity: 2,
      },
    ],
  },
];

describe("StaffOrdersQueue", () => {
  it("renders order cards, tap-to-call link, Mark cash paid button, and sound toggle", () => {
    render(<StaffOrdersQueue initialOrders={SAMPLE_ORDERS} />);

    expect(screen.getAllByText("#1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Call 9876543210").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Mark cash paid" }).length).toBeGreaterThan(0);

    const soundBtn = screen.getByRole("button", { name: "Sound: Off" });
    fireEvent.click(soundBtn);
    expect(screen.getByRole("button", { name: "Sound: On" })).toBeTruthy();

    // Opening Reject reveals required reason input and Confirm reject button (disabled until filled).
    fireEvent.click(screen.getAllByRole("button", { name: "Reject" })[0]);
    const confirmReject = screen.getAllByRole("button", {
      name: "Confirm reject",
    })[0] as HTMLButtonElement;
    expect(confirmReject.disabled).toBe(true);
  });

  it("shows Retry refund action only to owner when refund_id is missing", () => {
    const failedRefund: StaffOrder[] = [
      {
        ...SAMPLE_ORDERS[1],
        id: "ord-rfnd",
        order_number: 9,
        status: "rejected",
        payment_status: "refund_pending",
        refund_id: null,
      },
    ];

    const { rerender } = render(
      <StaffOrdersQueue initialOrders={failedRefund} role="staff" />,
    );
    expect(screen.queryByRole("button", { name: "Retry refund" })).toBeNull();

    rerender(<StaffOrdersQueue initialOrders={failedRefund} role="owner" />);
    expect(screen.getByRole("button", { name: "Retry refund" })).toBeTruthy();
  });
});
