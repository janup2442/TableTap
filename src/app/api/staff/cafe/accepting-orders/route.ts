import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { acceptingOrdersSchema } from "@/lib/validation/auth";
import { log } from "@/lib/log";

export async function PATCH(request: Request) {
  const auth = await requireApiRole(["owner", "staff"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = acceptingOrdersSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: cafe, error: fetchError } = await supabase
    .from("cafe")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (fetchError || !cafe) {
    return NextResponse.json({ error: "Café profile not found." }, { status: 404 });
  }

  const { error } = await supabase
    .from("cafe")
    .update({ accepting_orders: parsed.data.acceptingOrders })
    .eq("id", cafe.id);

  if (error) {
    return NextResponse.json({ error: "Could not update accepting orders." }, { status: 502 });
  }

  log.info("accepting_orders_updated", {
    userId: auth.session.userId,
    role: auth.session.role,
    acceptingOrders: parsed.data.acceptingOrders,
  });

  return NextResponse.json({ acceptingOrders: parsed.data.acceptingOrders });
}
