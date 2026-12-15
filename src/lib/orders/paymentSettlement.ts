import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { OrderStatus } from "@/lib/orders/estimate";
import { computeLiveEstimatedMinutes } from "@/lib/orders/estimateServer";
import { isOrderExpired } from "@/lib/orders/expiry";
import { createRazorpayRefund } from "@/lib/payments/razorpay";
import { broadcastOrderUpdate } from "@/lib/realtime/broadcast";
import { log } from "@/lib/log";

type OrderSettlementRow = {
  id: string;
  token: string;
  status: string;
  payment_method: string;
  payment_status: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  refund_id: string | null;
  total_paise: number;
  created_at: string;
};

export type SettlementResult =
  | { outcome: "not_found" }
  | { outcome: "order_mismatch" }
  | { outcome: "placed"; status: "placed"; paymentStatus: "paid" }
  | { outcome: "already_paid"; status: string; paymentStatus: string }
  | {
      outcome: "expired_refund_pending";
      status: "cancelled";
      paymentStatus: "refund_pending";
      refundId: string | null;
    };

/**
 * Initiates a Razorpay refund for a paid order (`rejected` or late-captured).
 * Always records `payment_status = "refund_pending"` even if Razorpay errors,
 * so the owner sees `"Retry refund"` until settled via webhook (Requirement 9.5).
 */
export async function initiateOrderRefund(
  admin: SupabaseClient<Database>,
  order: {
    id: string;
    token: string;
    status: string;
    razorpay_payment_id: string | null;
    total_paise?: number;
  },
  reason: string,
): Promise<{ ok: boolean; refundId: string | null; paymentStatus: string }> {
  if (!order.razorpay_payment_id) {
    await admin
      .from("orders")
      .update({ payment_status: "refund_pending" })
      .eq("id", order.id);

    log.error("payment.refund.missing_payment_id", {
      orderId: order.id,
      status: order.status,
    });
    return { ok: false, refundId: null, paymentStatus: "refund_pending" };
  }

  let refundId: string | null = null;
  let apiOk = false;

  try {
    const refund = await createRazorpayRefund({
      paymentId: order.razorpay_payment_id,
      notes: { order_id: order.id, reason },
    });
    refundId = refund.id ?? null;
    apiOk = Boolean(refundId);
  } catch (err) {
    log.error("payment.refund.api_failed", {
      orderId: order.id,
      status: order.status,
      message: err instanceof Error ? err.message : "unknown",
    });
  }

  await admin
    .from("orders")
    .update({
      payment_status: "refund_pending",
      ...(refundId ? { refund_id: refundId } : {}),
    })
    .eq("id", order.id);

  await broadcastOrderUpdate(order.token, {
    status: order.status as OrderStatus,
    estimatedMinutes: null,
  });

  if (apiOk) {
    log.info("payment.refund.initiated", {
      orderId: order.id,
      status: order.status,
      paymentStatus: "refund_pending",
    });
  }

  return { ok: apiOk, refundId, paymentStatus: "refund_pending" };
}

/**
 * Shared idempotent payment capture handler for both `POST /api/payments/verify`
 * and `POST /api/webhooks/razorpay` (`payment.captured`) — Requirement 7.3 & 7.4.
 */
export async function settleCapturedPayment(
  admin: SupabaseClient<Database>,
  params: {
    token?: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
  },
  now: Date = new Date(),
): Promise<SettlementResult> {
  const baseQuery = admin
    .from("orders")
    .select(
      "id, token, status, payment_method, payment_status, razorpay_order_id, razorpay_payment_id, refund_id, total_paise, created_at",
    );

  const { data: order, error } = params.token
    ? await baseQuery.eq("token", params.token).maybeSingle()
    : await baseQuery
        .eq("razorpay_order_id", params.razorpayOrderId)
        .maybeSingle();

  if (error || !order) {
    return { outcome: "not_found" };
  }

  const row = order as OrderSettlementRow;

  if (
    row.razorpay_order_id &&
    row.razorpay_order_id !== params.razorpayOrderId
  ) {
    return { outcome: "order_mismatch" };
  }

  const expired = isOrderExpired(
    { status: row.status, created_at: row.created_at },
    now,
  );

  // Requirement 7.4: Never mark an expired/cancelled/rejected order as placed; refund late capture.
  if (expired || row.status === "cancelled" || row.status === "rejected") {
    if (row.status === "pending_payment") {
      await admin
        .from("orders")
        .update({ status: "cancelled" })
        .eq("id", row.id)
        .eq("status", "pending_payment");
    }

    if (
      row.payment_status === "refunded" ||
      (row.payment_status === "refund_pending" && row.refund_id)
    ) {
      return {
        outcome: "expired_refund_pending",
        status: "cancelled",
        paymentStatus: "refund_pending",
        refundId: row.refund_id,
      };
    }

    // Store payment ID before calling refund API so retry-refund works even on failure.
    await admin
      .from("orders")
      .update({
        razorpay_payment_id: params.razorpayPaymentId,
        payment_status: "refund_pending",
      })
      .eq("id", row.id);

    const refundRes = await initiateOrderRefund(
      admin,
      {
        id: row.id,
        token: row.token,
        status: row.status === "rejected" ? "rejected" : "cancelled",
        razorpay_payment_id: params.razorpayPaymentId,
        total_paise: row.total_paise,
      },
      "late_capture_after_expiry",
    );

    log.warn("payment.late_capture_refunded", {
      orderId: row.id,
      refundOk: refundRes.ok,
    });

    return {
      outcome: "expired_refund_pending",
      status: "cancelled",
      paymentStatus: "refund_pending",
      refundId: refundRes.refundId,
    };
  }

  // Idempotent duplicate verify / webhook after payment already captured.
  if (row.payment_status === "paid" && row.status !== "pending_payment") {
    if (!row.razorpay_payment_id) {
      await admin
        .from("orders")
        .update({ razorpay_payment_id: params.razorpayPaymentId })
        .eq("id", row.id);
    }
    return {
      outcome: "already_paid",
      status: row.status,
      paymentStatus: row.payment_status,
    };
  }

  // Transition pending_payment -> placed atomically via set_order_status.
  const { data: rpcRows, error: rpcError } = await admin.rpc(
    "set_order_status",
    {
      p_order_id: row.id,
      p_from_status: ["pending_payment"],
      p_to_status: "placed",
    },
  );

  if (rpcError) {
    throw new Error(`set_order_status failed: ${rpcError.message}`);
  }

  const transitioned = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
  if (!transitioned) {
    // Lost concurrent race; check if another handler placed it or cancelled it.
    const { data: latest } = await admin
      .from("orders")
      .select("status, payment_status")
      .eq("id", row.id)
      .maybeSingle();

    if (latest && latest.payment_status === "paid") {
      return {
        outcome: "already_paid",
        status: latest.status,
        paymentStatus: latest.payment_status,
      };
    }

    await admin
      .from("orders")
      .update({
        razorpay_payment_id: params.razorpayPaymentId,
        payment_status: "refund_pending",
      })
      .eq("id", row.id);

    const refundRes = await initiateOrderRefund(
      admin,
      {
        id: row.id,
        token: row.token,
        status: latest?.status ?? "cancelled",
        razorpay_payment_id: params.razorpayPaymentId,
      },
      "race_after_expiry",
    );

    return {
      outcome: "expired_refund_pending",
      status: "cancelled",
      paymentStatus: "refund_pending",
      refundId: refundRes.refundId,
    };
  }

  await admin
    .from("orders")
    .update({
      payment_status: "paid",
      razorpay_payment_id: params.razorpayPaymentId,
    })
    .eq("id", row.id);

  const estimatedMinutes = await computeLiveEstimatedMinutes(admin, {
    status: "placed",
    created_at: transitioned.created_at,
  });

  await broadcastOrderUpdate(row.token, {
    status: "placed",
    estimatedMinutes,
  });

  log.info("payment.captured_placed", {
    orderId: row.id,
    status: "placed",
  });

  return {
    outcome: "placed",
    status: "placed",
    paymentStatus: "paid",
  };
}
