import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ORDER_STATUS_LABELS,
  type OrderStatus,
} from "@/lib/orders/estimate";
import { evaluateOrderTransition } from "@/lib/orders/transitions";
import { computeLiveEstimatedMinutes } from "@/lib/orders/estimateServer";
import { initiateOrderRefund } from "@/lib/orders/paymentSettlement";
import { staffStatusTransitionSchema } from "@/lib/validation/orders";
import { broadcastOrderUpdate } from "@/lib/realtime/broadcast";
import { log } from "@/lib/log";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiRole(["owner", "staff"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = staffStatusTransitionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid status update." },
      { status: 400 },
    );
  }

  const { toStatus, rejectReason } = parsed.data;

  try {
    const admin = createAdminClient();
    const { data: existing, error: readError } = await admin
      .from("orders")
      .select(
        "id, token, status, payment_method, payment_status, reject_reason, ready_at, completed_at, created_at",
      )
      .eq("id", id)
      .maybeSingle();

    if (readError) {
      log.error("staff.order.read_failed", {
        orderId: id,
        message: readError.message,
      });
      return NextResponse.json(
        { error: "Couldn't load this order." },
        { status: 500 },
      );
    }

    if (!existing) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const currentStatus = existing.status as OrderStatus;
    const evaluation = evaluateOrderTransition(currentStatus, toStatus);

    if (evaluation.kind === "idempotent") {
      return NextResponse.json(
        {
          order: {
            id: existing.id,
            status: existing.status,
            payment_status: existing.payment_status,
            reject_reason: existing.reject_reason,
            ready_at: existing.ready_at,
            completed_at: existing.completed_at,
          },
        },
        { status: 200 },
      );
    }

    if (evaluation.kind === "invalid") {
      const fromLabel = ORDER_STATUS_LABELS[currentStatus] ?? currentStatus;
      const toLabel = ORDER_STATUS_LABELS[toStatus];
      return NextResponse.json(
        { error: `Cannot move an order from "${fromLabel}" to "${toLabel}".` },
        { status: 409 },
      );
    }

    const { data: rpcRows, error: rpcError } = await admin.rpc(
      "set_order_status",
      {
        p_order_id: id,
        p_from_status: [...evaluation.fromStatuses],
        p_to_status: toStatus,
        ...(toStatus === "rejected" && rejectReason
          ? { p_reason: rejectReason }
          : {}),
      },
    );

    if (rpcError) {
      log.error("staff.order.transition_failed", {
        orderId: id,
        toStatus,
        message: rpcError.message,
      });
      return NextResponse.json(
        { error: "Couldn't update the order right now." },
        { status: 500 },
      );
    }

    const updated = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
    if (!updated) {
      // Check if a concurrent request already applied the exact same target status.
      const { data: latest } = await admin
        .from("orders")
        .select(
          "id, status, payment_status, reject_reason, ready_at, completed_at",
        )
        .eq("id", id)
        .maybeSingle();

      if (latest && latest.status === toStatus) {
        return NextResponse.json({ order: latest }, { status: 200 });
      }
      return NextResponse.json(
        { error: "Order status changed elsewhere. Refresh and try again." },
        { status: 409 },
      );
    }

    let finalPaymentStatus = updated.payment_status;
    let finalRefundId = updated.refund_id;

    if (
      updated.status === "rejected" &&
      updated.payment_method === "online" &&
      updated.payment_status === "paid"
    ) {
      const refundResult = await initiateOrderRefund(
        admin,
        {
          id: updated.id,
          token: updated.token,
          status: updated.status,
          razorpay_payment_id: updated.razorpay_payment_id,
          total_paise: updated.total_paise,
        },
        "rejected_by_cafe",
      );
      finalPaymentStatus = refundResult.paymentStatus;
      finalRefundId = refundResult.refundId;
    }

    const estimatedMinutes = await computeLiveEstimatedMinutes(admin, {
      status: updated.status,
      created_at: updated.created_at,
    });

    await broadcastOrderUpdate(updated.token, {
      status: updated.status as OrderStatus,
      estimatedMinutes,
    });

    log.info("staff.order.status_updated", {
      orderId: updated.id,
      fromStatus: currentStatus,
      toStatus: updated.status,
      userId: auth.session.userId,
      role: auth.session.role,
    });

    return NextResponse.json(
      {
        order: {
          id: updated.id,
          status: updated.status,
          payment_status: finalPaymentStatus,
          refund_id: finalRefundId,
          reject_reason: updated.reject_reason,
          ready_at: updated.ready_at,
          completed_at: updated.completed_at,
          estimated_minutes: estimatedMinutes,
        },
      },
      { status: 200 },
    );
  } catch (err) {
    log.error("staff.order.status_exception", {
      orderId: id,
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { error: "Couldn't update the order right now." },
      { status: 500 },
    );
  }
}
