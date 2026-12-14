import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

async function DashboardGate({ children }: { children: ReactNode }) {
  await connection();
  const session = await requirePageSession();
  const supabase = await createClient();
  const { data: cafe } = await supabase
    .from("cafe")
    .select("name, logo_path")
    .limit(1)
    .maybeSingle();

  return (
    <DashboardShell
      role={session.role}
      cafeName={cafe?.name ?? "My Café"}
      logoPath={cafe?.logo_path ?? null}
    >
      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-full flex-1 items-center justify-center bg-page p-6 text-sm text-muted">
          Loading dashboard...
        </div>
      }
    >
      <DashboardGate>{children}</DashboardGate>
    </Suspense>
  );
}
