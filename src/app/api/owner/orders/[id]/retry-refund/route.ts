import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { initiateOrderRefund } from "@/lib/orders/paymentSettlement";
import { createAdminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/log";

const uuidSchema = z.string().uuid();

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiRole(["owner"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: order, error } = await admin
      .from("orders")
      .select(
        "id, token, status, payment_method, payment_status, razorpay_payment_id, refund_id, total_paise",
      )
      .eq("id", id)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Couldn't load order for refund retry." },
        { status: 500 },
      );
    }
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (order.payment_status === "refunded") {
      return NextResponse.json(
        {
          order: {
            id: order.id,
            payment_status: "refunded",
            refund_id: order.refund_id,
          },
        },
        { status: 200 },
      );
    }

    if (order.payment_status !== "refund_pending") {
      return NextResponse.json(
        { error: "Only pending refunds can be retried." },
        { status: 409 },
      );
    }

    if (order.refund_id) {
      return NextResponse.json(
        {
          order: {
            id: order.id,
            payment_status: "refund_pending",
            refund_id: order.refund_id,
          },
        },
        { status: 200 },
      );
    }

    const result = await initiateOrderRefund(
      admin,
      {
        id: order.id,
        token: order.token,
        status: order.status,
        razorpay_payment_id: order.razorpay_payment_id,
        total_paise: order.total_paise,
      },
      "owner_retry_refund",
    );

    if (!result.ok) {
      return NextResponse.json(
        {
          error:
            "Razorpay refund retry failed. Check Razorpay dashboard or try again.",
        },
        { status: 502 },
      );
    }

    log.info("owner.order.refund_retried", {
      orderId: order.id,
      userId: auth.session.userId,
    });

    return NextResponse.json(
      {
        order: {
          id: order.id,
          payment_status: result.paymentStatus,
          refund_id: result.refundId,
        },
      },
      { status: 200 },
    );
  } catch (err) {
    log.error("owner.order.retry_refund_exception", {
      orderId: id,
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { error: "Couldn't retry refund right now." },
      { status: 500 },
    );
  }
}
