"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { log } from "@/lib/log";
import { resolveTableDeleteStrategy } from "@/lib/tables/qr";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/menu";
import { createTableSchema, renameTableSchema } from "@/lib/validation/tables";

export type TableActionResult =
  | { ok: true; message?: string; action?: "deleted" | "deactivated" }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

async function requireOwner() {
  const session = await getSession();
  if (!session) return { ok: false as const, error: "Please sign in again." };
  if (session.role !== "owner") {
    return { ok: false as const, error: "Only the café owner can manage tables." };
  }
  return { ok: true as const, session };
}

export async function createTableAction(input: {
  number: string;
  label: string;
}): Promise<TableActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  const parsed = createTableSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("tables").insert({
    number: parsed.data.number,
    label: parsed.data.label,
    active: true,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: `Table #${parsed.data.number} already exists.`,
        fieldErrors: { number: `Table #${parsed.data.number} already exists.` },
      };
    }
    return { ok: false, error: "Could not create table." };
  }

  log.info("table_created", { userId: owner.session.userId, number: parsed.data.number });
  revalidatePath("/dashboard/tables");
  return { ok: true, message: `Added Table ${parsed.data.number}.` };
}

export async function renameTableAction(
  id: string,
  label: string,
): Promise<TableActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  if (!uuidSchema.safeParse(id).success) {
    return { ok: false, error: "Invalid table." };
  }

  const parsed = renameTableSchema.safeParse({ label });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid label.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("tables")
    .update({ label: parsed.data.label })
    .eq("id", id);

  if (error) {
    return { ok: false, error: "Could not update table label." };
  }

  revalidatePath("/dashboard/tables");
  return { ok: true, message: "Table updated." };
}

export async function setTableActiveAction(
  id: string,
  active: boolean,
): Promise<TableActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  if (!uuidSchema.safeParse(id).success) {
    return { ok: false, error: "Invalid table." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tables")
    .update({ active })
    .eq("id", id)
    .select("number")
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: "Could not update table status." };
  }

  revalidatePath("/dashboard/tables");
  return {
    ok: true,
    message: `Table ${data.number} ${active ? "activated" : "deactivated"}.`,
  };
}

export async function deleteOrDeactivateTableAction(
  id: string,
): Promise<TableActionResult> {
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };

  if (!uuidSchema.safeParse(id).success) {
    return { ok: false, error: "Invalid table." };
  }

  const supabase = await createClient();
  const [{ data: table }, { count, error: countError }] = await Promise.all([
    supabase.from("tables").select("id, number").eq("id", id).maybeSingle(),
    supabase
      .from("orders")
      .select("id", { head: true, count: "exact" })
      .eq("table_id", id),
  ]);

  if (!table) {
    return { ok: false, error: "Table not found." };
  }
  if (countError) {
    return { ok: false, error: "Could not check table orders." };
  }

  const strategy = resolveTableDeleteStrategy(count ?? 0);
  if (strategy === "deactivate") {
    const { error: updErr } = await supabase
      .from("tables")
      .update({ active: false })
      .eq("id", id);
    if (updErr) {
      return { ok: false, error: "Could not deactivate table." };
    }
    revalidatePath("/dashboard/tables");
    return {
      ok: true,
      action: "deactivated",
      message: `Table ${table.number} has past orders, so it was deactivated instead of deleted.`,
    };
  }

  const { error: delErr } = await supabase.from("tables").delete().eq("id", id);
  if (delErr) {
    if (delErr.code === "23503") {
      await supabase.from("tables").update({ active: false }).eq("id", id);
      revalidatePath("/dashboard/tables");
      return {
        ok: true,
        action: "deactivated",
        message: `Table ${table.number} has past orders, so it was deactivated instead of deleted.`,
      };
    }
    return { ok: false, error: "Could not delete table." };
  }

  log.info("table_deleted", { userId: owner.session.userId, tableId: id });
  revalidatePath("/dashboard/tables");
  return { ok: true, action: "deleted", message: `Table ${table.number} deleted.` };
}
