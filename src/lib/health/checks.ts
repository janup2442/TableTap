import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CheckFns, CheckResult } from "./run";

const BUCKET = "menu-images";

async function database(): Promise<CheckResult> {
  const { error } = await createAdminClient()
    .from("cafe")
    .select("id", { head: true, count: "exact" });
  return error ? { ok: false, detail: "read failed" } : { ok: true };
}

/** Confirms the Auth service answers for this project and the anon key is accepted. */
async function auth(): Promise<CheckResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return { ok: false, detail: "not configured" };
  const res = await fetch(`${url}/auth/v1/settings`, {
    headers: { apikey: anonKey },
    signal: AbortSignal.timeout(5000),
  });
  return res.ok ? { ok: true } : { ok: false, detail: `auth returned ${res.status}` };
}

async function storage(): Promise<CheckResult> {
  const { error } = await createAdminClient().storage.getBucket(BUCKET);
  return error ? { ok: false, detail: "bucket not reachable" } : { ok: true };
}

/** Only checks that the keys exist. Never reports their values. */
async function razorpay(): Promise<CheckResult> {
  const missing = ["NEXT_PUBLIC_RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"].filter(
    (name) => !process.env[name],
  );
  return missing.length === 0
    ? { ok: true }
    : { ok: false, detail: `missing: ${missing.join(", ")}` };
}

export const liveChecks: CheckFns = { database, auth, storage, razorpay };
