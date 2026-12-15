import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OrderStatus } from "@/lib/orders/estimate";
import { settleCapturedPayment } from "@/lib/orders/paymentSettlement";
import { getRazorpayWebhookSecret } from "@/lib/payments/razorpay";
import { verifyRazorpayWebhookSignature } from "@/lib/payments/signature";
import { broadcastOrderUpdate } from "@/lib/realtime/broadcast";
import { log } from "@/lib/log";
import type { Json } from "@/lib/supabase/types";

type RazorpayWebhookPayload = {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
      };
    };
  };
};

export async function POST(request: Request) {
  const secret = getRazorpayWebhookSecret();
  if (!secret) {
    log.error("webhook.razorpay.missing_secret", {});
    return NextResponse.json(
      { error: "Webhook secret is not configured." },
      { status: 500 },
    );
  }

  const signature = request.headers.get("x-razorpay-signature")?.trim() ?? "";
  const rawBody = await request.text();

  const signatureOk = verifyRazorpayWebhookSignature({
    rawBody,
    signature,
    secret,
  });

  if (!signatureOk) {
    log.warn("webhook.razorpay.invalid_signature", {});
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 400 },
    );
  }

  let parsed: RazorpayWebhookPayload;
  try {
    parsed = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const eventType = typeof parsed.event === "string" ? parsed.event : "unknown";
  const headerEventId = request.headers.get("x-razorpay-event-id")?.trim();
  const eventId =
    headerEventId && headerEventId.length > 0
      ? headerEventId
      : `hash:${crypto.createHash("sha256").update(rawBody, "utf8").digest("hex")}`;

  const admin = createAdminClient();

  const { error: insertEventError } = await admin.from("payment_events").insert({
    event_id: eventId,
    type: eventType,
    payload: parsed as unknown as NonNullable<Json>,
  });

  if (insertEventError) {
    if (insertEventError.code === "23505") {
      log.info("webhook.razorpay.duplicate", { eventId, type: eventType });
      return NextResponse.json({ ok: true, duplicate: true }, { status: 200 });
    }
    log.error("webhook.razorpay.record_failed", {
      eventId,
      type: eventType,
      message: insertEventError.message,
    });
    return NextResponse.json(
      { error: "Couldn't record webhook event." },
      { status: 500 },
    );
  }

  try {
    if (eventType === "payment.captured") {
      const paymentEntity = parsed.payload?.payment?.entity;
      const razorpayOrderId = paymentEntity?.order_id;
      const razorpayPaymentId = paymentEntity?.id;

      if (razorpayOrderId && razorpayPaymentId) {
        await settleCapturedPayment(admin, {
          razorpayOrderId,
          razorpayPaymentId,
        });
      }
    } else if (eventType === "payment.failed") {
      const paymentEntity = parsed.payload?.payment?.entity;
      const razorpayOrderId = paymentEntity?.order_id;
      const razorpayPaymentId = paymentEntity?.id;

      if (razorpayOrderId) {
        const { data: order } = await admin
          .from("orders")
          .select("id, token, status")
          .eq("razorpay_order_id", razorpayOrderId)
          .maybeSingle();

        if (order && order.status === "pending_payment") {
          await admin
            .from("orders")
            .update({
              status: "cancelled",
              payment_status: "failed",
              ...(razorpayPaymentId ? { razorpay_payment_id: razorpayPaymentId } : {}),
            })
            .eq("id", order.id)
            .eq("status", "pending_payment");

          await broadcastOrderUpdate(order.token, {
            status: "cancelled",
            estimatedMinutes: null,
          });

          log.info("webhook.razorpay.payment_failed", {
            eventId,
            orderId: order.id,
            status: "cancelled",
          });
        }
      }
    } else if (eventType === "refund.processed") {
      const refundEntity = parsed.payload?.refund?.entity;
      const refundId = refundEntity?.id;
      const paymentId = refundEntity?.payment_id;

      if (paymentId || refundId) {
        const query = admin
          .from("orders")
          .select("id, token, status, payment_status");
        const { data: order } = paymentId
          ? await query.eq("razorpay_payment_id", paymentId).maybeSingle()
          : await query.eq("refund_id", refundId!).maybeSingle();

        if (order && order.payment_status !== "refunded") {
          await admin
            .from("orders")
            .update({
              payment_status: "refunded",
              ...(refundId ? { refund_id: refundId } : {}),
            })
            .eq("id", order.id);

          await broadcastOrderUpdate(order.token, {
            status: order.status as OrderStatus,
            estimatedMinutes: null,
          });

          log.info("webhook.razorpay.refund_processed", {
            eventId,
            orderId: order.id,
            paymentStatus: "refunded",
          });
        }
      }
    } else if (eventType === "refund.failed") {
      const refundEntity = parsed.payload?.refund?.entity;
      log.warn("webhook.razorpay.refund_failed", {
        eventId,
        refundId: refundEntity?.id,
      });
    } else {
      log.info("webhook.razorpay.ignored_event", { eventId, type: eventType });
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    // Allow Razorpay to retry if transient failure happened after event insert.
    await admin.from("payment_events").delete().eq("event_id", eventId);
    log.error("webhook.razorpay.processing_failed", {
      eventId,
      type: eventType,
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { error: "Webhook processing error." },
      { status: 500 },
    );
  }
}
