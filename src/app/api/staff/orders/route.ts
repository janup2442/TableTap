import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadStaffOrders } from "@/lib/orders/staffOrders";
import { log } from "@/lib/log";

export async function GET() {
  const auth = await requireApiRole(["owner", "staff"]);
  if (!auth.ok) return auth.response;

  try {
    const supabase = await createClient();
    const result = await loadStaffOrders(supabase);

    if (!result.ok) {
      log.error("staff.orders.load_failed", {
        userId: auth.session.userId,
        message: result.error,
      });
      return NextResponse.json(
        { error: "Couldn't load orders right now." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      { orders: result.orders },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    log.error("staff.orders.load_exception", {
      userId: auth.session.userId,
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { error: "Couldn't load orders right now." },
      { status: 500 },
    );
  }
}
