import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth";
import { createSupabaseStaffLoginDeps, upsertStaffLogin } from "@/lib/auth/staffLogin";

export async function POST(request: Request) {
  const auth = await requireApiRole(["owner"]);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const result = await upsertStaffLogin(body, createSupabaseStaffLoginDeps());

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true, email: result.email, created: result.created });
}
