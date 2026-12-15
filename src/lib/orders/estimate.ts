import type { BadgeTone } from "@/components/ui";

export type OrderStatus =
  | "pending_payment"
  | "placed"
  | "accepted"
  | "preparing"
  | "ready"
  | "completed"
  | "rejected"
  | "cancelled";

export type PaymentStatus =
  | "unpaid"
  | "paid"
  | "failed"
  | "refund_pending"
  | "refunded";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Waiting for payment",
  placed: "Waiting for café",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready to pick",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export const ORDER_STATUS_TONES: Record<OrderStatus, BadgeTone> = {
  pending_payment: "warning",
  placed: "primary",
  accepted: "primary",
  preparing: "primary",
  ready: "success",
  completed: "success",
  rejected: "danger",
  cancelled: "neutral",
};

export const ACTIVE_QUEUE_STATUSES: readonly OrderStatus[] = [
  "placed",
  "accepted",
  "preparing",
];

export const TERMINAL_ORDER_STATUSES: readonly OrderStatus[] = [
  "completed",
  "rejected",
  "cancelled",
];

/** Requirement 10.1: base_minutes + per_order_minutes * orders_ahead */
export function calculateWaitMinutes(
  baseMinutes: number,
  perOrderMinutes: number,
  ordersAhead: number,
): number {
  return Math.max(1, baseMinutes + perOrderMinutes * Math.max(0, ordersAhead));
}

export function isTerminalStatus(status: string): boolean {
  return (TERMINAL_ORDER_STATUSES as readonly string[]).includes(status);
}

/** Customer-facing status label (shows "Delivered" when staff mark an order completed). */
export function customerOrderStatusLabel(status: OrderStatus): string {
  return status === "completed" ? "Delivered" : ORDER_STATUS_LABELS[status];
}
