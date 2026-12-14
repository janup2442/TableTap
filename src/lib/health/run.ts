export type CheckResult = {
  ok: boolean;
  /** Short, safe text. Never include secrets or raw error messages. */
  detail?: string;
};

export const CHECK_NAMES = ["database", "auth", "storage", "razorpay", "cron"] as const;
export type CheckName = (typeof CHECK_NAMES)[number];

export type CheckFns = Record<CheckName, () => Promise<CheckResult>>;

export type HealthReport = {
  /** True when the database check passes. This decides the HTTP status. */
  ok: boolean;
  checks: Record<CheckName, CheckResult>;
  checkedAt: string;
};

/**
 * Runs every check separately, so one failure never hides the others.
 * A thrown error becomes a generic failure with no message, because error
 * text can contain URLs or keys.
 */
export async function runHealthChecks(
  fns: CheckFns,
  now: () => Date = () => new Date(),
): Promise<HealthReport> {
  const entries = await Promise.all(
    CHECK_NAMES.map(async (name) => {
      try {
        return [name, await fns[name]()] as const;
      } catch {
        return [name, { ok: false, detail: "check failed" }] as const;
      }
    }),
  );
  const checks = Object.fromEntries(entries) as Record<CheckName, CheckResult>;
  return { ok: checks.database.ok, checks, checkedAt: now().toISOString() };
}
