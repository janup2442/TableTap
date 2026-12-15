import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OrderStatus } from "@/lib/orders/estimate";
import { computeLiveEstimatedMinutes } from "@/lib/orders/estimateServer";
import { broadcastOrderUpdate } from "@/lib/realtime/broadcast";
import { log } from "@/lib/log";

const uuidSchema = z.string().uuid();

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiRole(["owner", "staff"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: existing, error: readError } = await admin
      .from("orders")
      .select("id, token, status, payment_method, payment_status, created_at")
      .eq("id", id)
      .maybeSingle();

    if (readError) {
      log.error("staff.order.mark_paid_read_failed", {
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

    if (existing.payment_method !== "cash") {
      return NextResponse.json(
        { error: "Only cash orders can be marked paid at the counter." },
        { status: 409 },
      );
    }

    if (existing.status === "cancelled" || existing.status === "rejected") {
      return NextResponse.json(
        { error: "Cannot mark a cancelled or rejected order as paid." },
        { status: 409 },
      );
    }

    if (existing.payment_status === "paid") {
      return NextResponse.json(
        {
          order: {
            id: existing.id,
            status: existing.status,
            payment_status: "paid",
          },
        },
        { status: 200 },
      );
    }

    const { data: updated, error: updateError } = await admin
      .from("orders")
      .update({ payment_status: "paid" })
      .eq("id", id)
      .eq("payment_method", "cash")
      .eq("payment_status", "unpaid")
      .select("id, token, status, payment_status, created_at")
      .maybeSingle();

    if (updateError) {
      log.error("staff.order.mark_paid_failed", {
        orderId: id,
        message: updateError.message,
      });
      return NextResponse.json(
        { error: "Couldn't update payment state right now." },
        { status: 500 },
      );
    }

    if (!updated) {
      const { data: latest } = await admin
        .from("orders")
        .select("id, status, payment_status")
        .eq("id", id)
        .maybeSingle();
      if (latest && latest.payment_status === "paid") {
        return NextResponse.json({ order: latest }, { status: 200 });
      }
      return NextResponse.json(
        { error: "Order payment state changed elsewhere. Refresh and try again." },
        { status: 409 },
      );
    }

    const estimatedMinutes = await computeLiveEstimatedMinutes(admin, {
      status: updated.status,
      created_at: updated.created_at,
    });

    await broadcastOrderUpdate(updated.token, {
      status: updated.status as OrderStatus,
      estimatedMinutes,
    });

    log.info("staff.order.marked_paid", {
      orderId: updated.id,
      userId: auth.session.userId,
      role: auth.session.role,
    });

    return NextResponse.json(
      {
        order: {
          id: updated.id,
          status: updated.status,
          payment_status: updated.payment_status,
        },
      },
      { status: 200 },
    );
  } catch (err) {
    log.error("staff.order.mark_paid_exception", {
      orderId: id,
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { error: "Couldn't update payment state right now." },
      { status: 500 },
    );
  }
}
