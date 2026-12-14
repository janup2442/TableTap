import { liveChecks } from "@/lib/health/checks";
import { runHealthChecks } from "@/lib/health/run";

export async function GET() {
  const report = await runHealthChecks(liveChecks);
  return Response.json(report, {
    status: report.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
