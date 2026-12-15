import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidOrderToken } from "@/lib/orders/token";
import { settleCapturedPayment } from "@/lib/orders/paymentSettlement";
import { getRazorpayKeySecret } from "@/lib/payments/razorpay";
import { verifyRazorpayPaymentSignature } from "@/lib/payments/signature";
import { log } from "@/lib/log";

const verifyPaymentSchema = z.object({
  token: z.string().refine(isValidOrderToken, "Invalid order token."),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 },
    );
  }

  const parsed = verifyPaymentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Missing or invalid payment details." },
      { status: 400 },
    );
  }

  const secret = getRazorpayKeySecret();
  if (!secret) {
    log.error("payment.verify.missing_secret", {});
    return NextResponse.json(
      { error: "Online payment verification is unavailable." },
      { status: 500 },
    );
  }

  const { token, razorpay_order_id, razorpay_payment_id, razorpay_signature } =
    parsed.data;

  const signatureOk = verifyRazorpayPaymentSignature({
    orderId: razorpay_order_id,
    paymentId: razorpay_payment_id,
    signature: razorpay_signature,
    secret,
  });

  if (!signatureOk) {
    log.warn("payment.verify.invalid_signature", {});
    return NextResponse.json(
      { error: "Invalid payment signature." },
      { status: 400 },
    );
  }

  try {
    const admin = createAdminClient();
    const settled = await settleCapturedPayment(admin, {
      token,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
    });

    if (settled.outcome === "not_found") {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (settled.outcome === "order_mismatch") {
      return NextResponse.json(
        { error: "Payment does not match this order." },
        { status: 400 },
      );
    }
    if (settled.outcome === "expired_refund_pending") {
      return NextResponse.json(
        {
          status: settled.status,
          paymentStatus: settled.paymentStatus,
          error:
            "Your 15-minute payment window expired. Any captured payment is being refunded automatically.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        status: settled.status,
        paymentStatus: settled.paymentStatus,
      },
      { status: 200 },
    );
  } catch (err) {
    log.error("payment.verify.exception", {
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { error: "Couldn't verify payment right now." },
      { status: 500 },
    );
  }
}
