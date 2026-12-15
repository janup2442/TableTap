export const PAYMENT_WINDOW_SECONDS = 900; // 15 minutes

/** True when an online order is still pending_payment past the 15-minute window. */
export function isOrderExpired(
  order: { status: string; created_at: string },
  now: Date = new Date(),
): boolean {
  if (order.status !== "pending_payment") return false;
  const createdMs = new Date(order.created_at).getTime();
  if (!Number.isFinite(createdMs)) return false;
  return now.getTime() - createdMs >= PAYMENT_WINDOW_SECONDS * 1000;
}

/** Whole seconds remaining before an unpaid online order expires (0..900). */
export function paymentSecondsRemaining(
  createdAt: string,
  now: Date = new Date(),
): number {
  const createdMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdMs)) return 0;
  const expiresAt = createdMs + PAYMENT_WINDOW_SECONDS * 1000;
  return Math.max(0, Math.ceil((expiresAt - now.getTime()) / 1000));
}
