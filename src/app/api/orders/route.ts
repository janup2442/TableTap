import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createOrderSchema } from "@/lib/validation/orders";
import { generateOrderToken } from "@/lib/orders/token";
import { consumeOrderRateLimit, extractClientIp } from "@/lib/rateLimit";
import { log } from "@/lib/log";
import { PAYMENT_WINDOW_SECONDS } from "@/lib/orders/expiry";
import {
  createRazorpayOrder,
  getRazorpayPublicKeyId,
} from "@/lib/payments/razorpay";
import type { Json } from "@/lib/supabase/types";

function mapCreateOrderRpcError(message: string): {
  status: number;
  error: string;
} {
  if (message.includes("CAFE_NOT_FOUND")) {
    return { status: 404, error: "This café is not set up yet." };
  }
  if (message.includes("CAFE_PAUSED")) {
    return {
      status: 409,
      error: "This café is paused right now and isn't taking new orders.",
    };
  }
  if (message.includes("INVALID_TABLE")) {
    return {
      status: 409,
      error: "This table isn't active right now. Ask staff or scan again.",
    };
  }
  if (message.includes("ITEMS_UNAVAILABLE:")) {
    const names = message.split("ITEMS_UNAVAILABLE:")[1]?.trim() || "some items";
    return {
      status: 409,
      error: `Unavailable items: ${names}. Remove them from your cart to continue.`,
    };
  }
  if (message.includes("INVALID_PICKUP_PAYMENT")) {
    return { status: 400, error: "Pickup orders require online payment." };
  }
  if (
    message.includes("EMPTY_ITEMS") ||
    message.includes("INVALID_QUANTITY") ||
    message.includes("INVALID_ORDER_TYPE") ||
    message.includes("INVALID_PAYMENT_METHOD")
  ) {
    return { status: 400, error: "Your order details are invalid." };
  }
  return {
    status: 500,
    error: "Couldn't place your order right now. Please try again.",
  };
}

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

  // Honeypot trap (FR-16): bots filling the hidden website field get a fake 201 with no DB write.
  if (
    rawBody &&
    typeof rawBody === "object" &&
    "website" in rawBody &&
    typeof (rawBody as { website?: unknown }).website === "string" &&
    (rawBody as { website: string }).website.trim().length > 0
  ) {
    return NextResponse.json(
      {
        token: generateOrderToken(),
        orderNumber: 1,
        totalPaise: 0,
        status: "placed",
      },
      { status: 201 },
    );
  }

  const parsed = createOrderSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      { error: firstIssue?.message ?? "Please check your order details." },
      { status: 400 },
    );
  }

  const ip = extractClientIp(request.headers);
  const rate = await consumeOrderRateLimit(ip);
  if (!rate.allowed) {
    log.warn("orders.rate_limited", {
      retryAfterSeconds: rate.retryAfterSeconds,
    });
    return NextResponse.json(
      {
        error:
          "Too many orders sent from this network. Wait a few minutes and try again.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const input = parsed.data;
  const token = generateOrderToken();
  const rpcItems: Json = input.items.map((item) => ({
    menu_item_id: item.menuItemId,
    quantity: item.quantity,
  }));

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("create_order", {
      p_type: input.type,
      p_table_number: (input.tableNumber ?? null) as unknown as number,
      p_customer_name: input.customerName,
      p_customer_phone: input.customerPhone,
      p_payment_method: input.paymentMethod,
      p_items: rpcItems,
      p_token: token,
    });

    if (error) {
      const mapped = mapCreateOrderRpcError(error.message ?? "");
      if (mapped.status >= 500) {
        log.error("orders.create.rpc_failed", {
          code: error.code,
          message: error.message,
        });
      } else {
        log.info("orders.create.rejected", {
          status: mapped.status,
          type: input.type,
        });
      }
      return NextResponse.json({ error: mapped.error }, { status: mapped.status });
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      log.error("orders.create.empty_result", {});
      return NextResponse.json(
        { error: "Couldn't place your order right now. Please try again." },
        { status: 500 },
      );
    }

    const initialStatus =
      input.paymentMethod === "cash" ? "placed" : "pending_payment";

    let razorpayPayload:
      | {
          keyId: string;
          orderId: string;
          amountPaise: number;
          currency: string;
          timeoutSeconds: number;
        }
      | undefined;

    if (input.paymentMethod === "online") {
      const keyId = getRazorpayPublicKeyId();
      if (!keyId) {
        await admin
          .from("orders")
          .update({ status: "cancelled" })
          .eq("id", row.id);
        log.error("orders.razorpay.missing_key_id", { orderId: row.id });
        return NextResponse.json(
          { error: "Online payments are not configured yet." },
          { status: 502 },
        );
      }

      try {
        const rzpOrder = await createRazorpayOrder({
          amountPaise: row.total_paise,
          receipt: row.id,
          notes: {
            order_id: row.id,
            order_number: String(row.order_number),
            type: input.type,
          },
        });

        const { error: saveRzpError } = await admin
          .from("orders")
          .update({ razorpay_order_id: rzpOrder.id })
          .eq("id", row.id);

        if (saveRzpError) {
          throw new Error(saveRzpError.message);
        }

        razorpayPayload = {
          keyId,
          orderId: rzpOrder.id,
          amountPaise: row.total_paise,
          currency: "INR",
          timeoutSeconds: PAYMENT_WINDOW_SECONDS,
        };
      } catch (err) {
        await admin
          .from("orders")
          .update({ status: "cancelled" })
          .eq("id", row.id);
        log.error("orders.razorpay.create_failed", {
          orderId: row.id,
          message: err instanceof Error ? err.message : "unknown",
        });
        return NextResponse.json(
          { error: "Payment service is temporarily unavailable. Please try again." },
          { status: 502 },
        );
      }
    }

    log.info("orders.created", {
      orderId: row.id,
      orderNumber: row.order_number,
      type: input.type,
      paymentMethod: input.paymentMethod,
      status: initialStatus,
    });

    return NextResponse.json(
      {
        id: row.id,
        token: row.token,
        orderNumber: row.order_number,
        totalPaise: row.total_paise,
        status: initialStatus,
        ...(razorpayPayload ? { razorpay: razorpayPayload } : {}),
      },
      { status: 201 },
    );
  } catch (err) {
    log.error("orders.create.exception", {
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { error: "Couldn't place your order right now. Please try again." },
      { status: 500 },
    );
  }
}
