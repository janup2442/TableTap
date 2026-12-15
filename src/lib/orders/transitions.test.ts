// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { OrderStatus } from "@/lib/orders/estimate";
import { currentIstDateString } from "@/lib/orders/staffOrders";
import {
  evaluateOrderTransition,
  type StaffTargetStatus,
} from "@/lib/orders/transitions";
import { staffStatusTransitionSchema } from "@/lib/validation/orders";

describe("evaluateOrderTransition (Spec Section 9)", () => {
  const validMoves: [OrderStatus, StaffTargetStatus][] = [
    ["placed", "accepted"],
    ["placed", "rejected"],
    ["placed", "ready"],
    ["accepted", "preparing"],
    ["accepted", "ready"],
    ["preparing", "ready"],
    ["ready", "completed"],
  ];

  it.each(validMoves)("allows %s -> %s", (from, to) => {
    const res = evaluateOrderTransition(from, to);
    expect(res.kind).toBe("transition");
  });

  const repeats: [OrderStatus, StaffTargetStatus][] = [
    ["accepted", "accepted"],
    ["rejected", "rejected"],
    ["preparing", "preparing"],
    ["ready", "ready"],
    ["completed", "completed"],
  ];

  it.each(repeats)("treats repeated %s -> %s as idempotent", (from, to) => {
    expect(evaluateOrderTransition(from, to)).toEqual({ kind: "idempotent" });
  });

  const invalidMoves: [OrderStatus, StaffTargetStatus][] = [
    ["pending_payment", "accepted"],
    ["pending_payment", "rejected"],
    ["pending_payment", "ready"],
    ["cancelled", "accepted"],
    ["placed", "preparing"],
    ["placed", "completed"],
    ["accepted", "rejected"],
    ["accepted", "completed"],
    ["preparing", "accepted"],
    ["preparing", "completed"],
    ["ready", "preparing"],
    ["completed", "ready"],
    ["rejected", "accepted"],
  ];

  it.each(invalidMoves)("rejects invalid move %s -> %s", (from, to) => {
    expect(evaluateOrderTransition(from, to)).toEqual({ kind: "invalid" });
  });
});

describe("staffStatusTransitionSchema", () => {
  it("requires rejectReason when rejecting and limits length to 200 chars", () => {
    expect(
      staffStatusTransitionSchema.safeParse({ toStatus: "rejected" }).success,
    ).toBe(false);
    expect(
      staffStatusTransitionSchema.safeParse({
        toStatus: "rejected",
        rejectReason: "   ",
      }).success,
    ).toBe(false);
    expect(
      staffStatusTransitionSchema.safeParse({
        toStatus: "rejected",
        rejectReason: "a".repeat(201),
      }).success,
    ).toBe(false);
    expect(
      staffStatusTransitionSchema.safeParse({
        toStatus: "rejected",
        rejectReason: "Out of stock",
      }).success,
    ).toBe(true);
    expect(
      staffStatusTransitionSchema.safeParse({ toStatus: "accepted" }).success,
    ).toBe(true);
  });
});

describe("currentIstDateString", () => {
  it("resolves midnight crossover in IST (+05:30)", () => {
    // 19:00 UTC on Dec 15 = 00:30 IST on Dec 16.
    expect(currentIstDateString(new Date("2026-12-15T19:00:00.000Z"))).toBe(
      "2026-12-16",
    );
  });
});
