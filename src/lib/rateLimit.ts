import "server-only";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/log";

export const ORDER_RATE_LIMIT = 30;
export const ORDER_RATE_WINDOW_MS = 10 * 60 * 1000;
const STALE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Floors a timestamp onto the current 10-minute fixed rate-limit bucket. */
export function getRateLimitWindowStart(now: Date = new Date()): Date {
  const bucketMs =
    Math.floor(now.getTime() / ORDER_RATE_WINDOW_MS) * ORDER_RATE_WINDOW_MS;
  return new Date(bucketMs);
}

/** Hashes client IPs before persisting rate-limit keys. */
export function hashClientIp(ip: string): string {
  return crypto
    .createHash("sha256")
    .update(`orders:${ip.trim() || "unknown"}`)
    .digest("hex");
}

/** Extracts the client IP from forwarded proxy headers. */
export function extractClientIp(headers: Pick<Headers, "get">): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

/**
 * Enforces 30 order creations per IP per 10 minutes via the Postgres
 * `rate_limits` table so limits hold across serverless instances.
 */
export async function consumeOrderRateLimit(
  ip: string,
  now: Date = new Date(),
): Promise<RateLimitResult> {
  const windowStart = getRateLimitWindowStart(now);
  const windowStartIso = windowStart.toISOString();
  const windowEndMs = windowStart.getTime() + ORDER_RATE_WINDOW_MS;
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowEndMs - now.getTime()) / 1000),
  );
  const key = hashClientIp(ip);

  try {
    const admin = createAdminClient();

    // Best-effort cleanup of expired buckets (>24h old).
    if (Math.random() < 0.05) {
      const staleIso = new Date(now.getTime() - STALE_WINDOW_MS).toISOString();
      void admin.from("rate_limits").delete().lt("window_start", staleIso);
    }

    const { data: existing, error: readError } = await admin
      .from("rate_limits")
      .select("count")
      .eq("key", key)
      .eq("window_start", windowStartIso)
      .maybeSingle();

    if (readError) {
      log.warn("orders.rate_limit.read_failed", { message: readError.message });
      return {
        allowed: true,
        remaining: ORDER_RATE_LIMIT,
        retryAfterSeconds,
      };
    }

    if (!existing) {
      const { error: insertError } = await admin.from("rate_limits").insert({
        key,
        window_start: windowStartIso,
        count: 1,
      });

      if (!insertError) {
        return {
          allowed: true,
          remaining: ORDER_RATE_LIMIT - 1,
          retryAfterSeconds,
        };
      }

      // Concurrent request inserted first; re-read before deciding.
      if (insertError.code === "23505") {
        const { data: raced } = await admin
          .from("rate_limits")
          .select("count")
          .eq("key", key)
          .eq("window_start", windowStartIso)
          .maybeSingle();
        const current = raced?.count ?? 1;
        if (current >= ORDER_RATE_LIMIT) {
          return { allowed: false, remaining: 0, retryAfterSeconds };
        }
        await admin
          .from("rate_limits")
          .update({ count: current + 1 })
          .eq("key", key)
          .eq("window_start", windowStartIso);
        return {
          allowed: true,
          remaining: Math.max(0, ORDER_RATE_LIMIT - (current + 1)),
          retryAfterSeconds,
        };
      }

      log.warn("orders.rate_limit.insert_failed", {
        message: insertError.message,
      });
      return {
        allowed: true,
        remaining: ORDER_RATE_LIMIT,
        retryAfterSeconds,
      };
    }

    if (existing.count >= ORDER_RATE_LIMIT) {
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    const nextCount = existing.count + 1;
    const { error: updateError } = await admin
      .from("rate_limits")
      .update({ count: nextCount })
      .eq("key", key)
      .eq("window_start", windowStartIso);

    if (updateError) {
      log.warn("orders.rate_limit.update_failed", {
        message: updateError.message,
      });
    }

    return {
      allowed: true,
      remaining: Math.max(0, ORDER_RATE_LIMIT - nextCount),
      retryAfterSeconds,
    };
  } catch (err) {
    log.warn("orders.rate_limit.exception", {
      message: err instanceof Error ? err.message : "unknown",
    });
    return {
      allowed: true,
      remaining: ORDER_RATE_LIMIT,
      retryAfterSeconds,
    };
  }
}
