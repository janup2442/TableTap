import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { log } from "@/lib/log";
import { createClient } from "@/lib/supabase/server";
import { availabilitySchema, uuidSchema } from "@/lib/validation/menu";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiRole(["owner", "staff"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid menu item ID." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsedBody = availabilitySchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Invalid availability value." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_items")
    .update({ available: parsedBody.data.available })
    .eq("id", parsedId.data)
    .select("id, available")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not update availability." }, { status: 502 });
  }
  if (!data) {
    return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
  }

  log.info("menu_item_availability_updated", {
    userId: auth.session.userId,
    role: auth.session.role,
    itemId: data.id,
    available: data.available,
  });

  revalidatePath("/dashboard/menu");
  revalidatePath("/");

  return NextResponse.json({ id: data.id, available: data.available });
}
