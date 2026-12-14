// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CHECK_NAMES, runHealthChecks, type CheckFns } from "./run";

const allOk = (): CheckFns => ({
  database: async () => ({ ok: true }),
  auth: async () => ({ ok: true }),
  storage: async () => ({ ok: true }),
  razorpay: async () => ({ ok: true }),
  cron: async () => ({ ok: true, detail: "last run 2026-01-01T00:00:00Z" }),
});

const fixedNow = () => new Date("2026-01-02T03:04:05.000Z");

describe("runHealthChecks", () => {
  it("returns every check, ok=true and a timestamp when all pass", async () => {
    const report = await runHealthChecks(allOk(), fixedNow);
    expect(Object.keys(report.checks).sort()).toEqual([...CHECK_NAMES].sort());
    expect(report.ok).toBe(true);
    expect(report.checkedAt).toBe("2026-01-02T03:04:05.000Z");
  });

  it("is not ok when the database check fails", async () => {
    const fns = { ...allOk(), database: async () => ({ ok: false, detail: "read failed" }) };
    const report = await runHealthChecks(fns, fixedNow);
    expect(report.ok).toBe(false);
    expect(report.checks.database).toEqual({ ok: false, detail: "read failed" });
  });

  it("stays ok when only a non-database check fails", async () => {
    const fns = { ...allOk(), storage: async () => ({ ok: false }) };
    const report = await runHealthChecks(fns, fixedNow);
    expect(report.ok).toBe(true);
    expect(report.checks.storage.ok).toBe(false);
  });

  it("turns a thrown error into a generic failure and keeps the other checks", async () => {
    const fns = {
      ...allOk(),
      auth: async () => {
        throw new Error("https://x.supabase.co key=SECRET123");
      },
    };
    const report = await runHealthChecks(fns, fixedNow);
    expect(report.checks.auth).toEqual({ ok: false, detail: "check failed" });
    expect(report.checks.database.ok).toBe(true);
    expect(JSON.stringify(report)).not.toContain("SECRET123");
  });
});
