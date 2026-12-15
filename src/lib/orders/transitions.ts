import type { OrderStatus } from "./estimate";

export const STAFF_TARGET_STATUSES = [
  "accepted",
  "rejected",
  "preparing",
  "ready",
  "completed",
] as const;

export type StaffTargetStatus = (typeof STAFF_TARGET_STATUSES)[number];

/** Allowed source statuses for each staff action (Spec Section 9). */
export const ALLOWED_FROM_STATUSES: Record<
  StaffTargetStatus,
  readonly OrderStatus[]
> = {
  accepted: ["placed"],
  rejected: ["placed"],
  preparing: ["accepted"],
  ready: ["placed", "accepted", "preparing"],
  completed: ["ready"],
};

export type TransitionEvaluation =
  | { kind: "idempotent" }
  | { kind: "transition"; fromStatuses: readonly OrderStatus[] }
  | { kind: "invalid" };

/**
 * Evaluates a requested staff status move against Spec Section 9:
 * - Repeating the same status is idempotent (Requirement 9.3).
 * - Shortcuts placed -> ready and accepted -> ready are allowed.
 * - Any other source status returns "invalid" (HTTP 409).
 */
export function evaluateOrderTransition(
  currentStatus: OrderStatus,
  targetStatus: StaffTargetStatus,
): TransitionEvaluation {
  if (currentStatus === targetStatus) {
    return { kind: "idempotent" };
  }
  const allowed = ALLOWED_FROM_STATUSES[targetStatus];
  if (allowed.includes(currentStatus)) {
    return { kind: "transition", fromStatuses: allowed };
  }
  return { kind: "invalid" };
}
