import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isOrderExpired,
  paymentSecondsRemaining,
} from "@/lib/orders/expiry";
import { isValidOrderToken } from "@/lib/orders/token";
import {
  createRazorpayOrder,
  getRazorpayPublicKeyId,
} from "@/lib/payments/razorpay";
import { broadcastOrderUpdate } from "@/lib/realtime/broadcast";
import { log } from "@/lib/log";

export async function POST(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!isValidOrderToken(token)) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  try {
    const admin = createAdminClient();
    const { data: order, error } = await admin
      .from("orders")
      .select(
        "id, token, order_number, type, status, payment_method, payment_status, razorpay_order_id, total_paise, created_at",
      )
      .eq("token", token)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Couldn't load this order right now." },
        { status: 500 },
      );
    }
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (
      isOrderExpired({ status: order.status, created_at: order.created_at })
    ) {
      await admin
        .from("orders")
        .update({ status: "cancelled" })
        .eq("id", order.id)
        .eq("status", "pending_payment");

      await broadcastOrderUpdate(order.token, {
        status: "cancelled",
        estimatedMinutes: null,
      });

      return NextResponse.json(
        {
          error:
            "This order expired after 15 minutes. Start a new order with the same items.",
        },
        { status: 409 },
      );
    }

    if (
      order.status !== "pending_payment" ||
      order.payment_method !== "online" ||
      order.payment_status === "paid"
    ) {
      return NextResponse.json(
        { error: "Payment is no longer pending for this order." },
        { status: 409 },
      );
    }

    const keyId = getRazorpayPublicKeyId();
    if (!keyId) {
      return NextResponse.json(
        { error: "Online payments are not configured right now." },
        { status: 502 },
      );
    }

    let rzpOrderId = order.razorpay_order_id;
    if (!rzpOrderId) {
      const rzpOrder = await createRazorpayOrder({
        amountPaise: order.total_paise,
        receipt: order.id,
        notes: {
          order_id: order.id,
          order_number: String(order.order_number),
          type: order.type,
        },
      });
      rzpOrderId = rzpOrder.id;
      await admin
        .from("orders")
        .update({ razorpay_order_id: rzpOrderId })
        .eq("id", order.id);
    }

    const timeoutSeconds = Math.max(1, paymentSecondsRemaining(order.created_at));

    return NextResponse.json(
      {
        razorpay: {
          keyId,
          orderId: rzpOrderId,
          amountPaise: order.total_paise,
          currency: "INR",
          timeoutSeconds,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    log.error("orders.retry_payment.failed", {
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { error: "Couldn't reopen online payment right now." },
      { status: 502 },
    );
  }
}
