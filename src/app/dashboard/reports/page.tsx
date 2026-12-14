import { Suspense } from "react";
import { connection } from "next/server";
import { Card } from "@/components/ui";
import { ForbiddenView } from "@/components/dashboard/ForbiddenView";
import { requirePageSession } from "@/lib/auth";

export const metadata = {
  title: "Reports | TableTap",
};

async function ReportsContent() {
  await connection();
  const session = await requirePageSession();
  if (session.role !== "owner") {
    return <ForbiddenView />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">Reports</h1>
        <p className="text-sm text-muted">
          Order history, daily totals, and CSV export in MVP task 10.
        </p>
      </div>

      <Card>
        <p className="text-sm text-muted">Reports are coming in MVP task 10.</p>
      </Card>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading reports...</p>}>
      <ReportsContent />
    </Suspense>
  );
}
