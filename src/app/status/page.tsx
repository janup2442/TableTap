import { Suspense } from "react";
import { connection } from "next/server";
import { liveChecks } from "@/lib/health/checks";
import { CHECK_NAMES, runHealthChecks } from "@/lib/health/run";

export const metadata = { title: "Status | TableTap" };

const LABELS = {
  database: "Database read",
  auth: "Auth configured",
  storage: "Storage bucket reachable",
  razorpay: "Razorpay keys configured",
  cron: "Last cron run",
} as const;

async function Checks() {
  // Run at request time, never at build time.
  await connection();
  const report = await runHealthChecks(liveChecks);
  return (
    <>
      <ul className="flex flex-col gap-2">
        {CHECK_NAMES.map((name) => {
          const check = report.checks[name];
          return (
            <li key={name} className="flex items-baseline gap-3">
              <span
                className={check.ok ? "font-semibold text-green-700" : "font-semibold text-red-700"}
              >
                {check.ok ? "PASS" : "FAIL"}
              </span>
              <span>{LABELS[name]}</span>
              {check.detail ? (
                <span className="text-sm text-zinc-600 dark:text-zinc-400">{check.detail}</span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">Checked at {report.checkedAt}</p>
    </>
  );
}

export default function StatusPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-6 py-16">
      <h1 className="text-3xl font-semibold">Status</h1>
      <Suspense fallback={<p>Running checks...</p>}>
        <Checks />
      </Suspense>
    </main>
  );
}
