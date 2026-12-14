import { Suspense } from "react";
import { connection } from "next/server";
import { Card } from "@/components/ui";
import { ForbiddenView } from "@/components/dashboard/ForbiddenView";
import { requirePageSession } from "@/lib/auth";

export const metadata = {
  title: "Tables | TableTap",
};

async function TablesContent() {
  await connection();
  const session = await requirePageSession();
  if (session.role !== "owner") {
    return <ForbiddenView />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">Tables & QR codes</h1>
        <p className="text-sm text-muted">
          Create tables and print QR codes in MVP task 5.
        </p>
      </div>

      <Card>
        <p className="text-sm text-muted">Table management is coming in MVP task 5.</p>
      </Card>
    </div>
  );
}

export default function TablesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading tables...</p>}>
      <TablesContent />
    </Suspense>
  );
}
