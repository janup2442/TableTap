import { Suspense } from "react";
import { connection } from "next/server";
import { ForbiddenView } from "@/components/dashboard/ForbiddenView";
import { requirePageSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildTableQrUrl, generateTableQrSvg } from "@/lib/tables/qr";
import { TablesManager } from "./TablesManager";

export const metadata = {
  title: "Tables | TableTap",
};

async function TablesContent() {
  await connection();
  const session = await requirePageSession();
  if (session.role !== "owner") {
    return <ForbiddenView />;
  }

  const supabase = await createClient();
  const [{ data: cafe }, { data: rawTables }] = await Promise.all([
    supabase.from("cafe").select("name").limit(1).maybeSingle(),
    supabase
      .from("tables")
      .select("id, number, label, active")
      .order("number", { ascending: true }),
  ]);

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const tables = await Promise.all(
    (rawTables ?? []).map(async (t) => {
      const qrUrl = buildTableQrUrl(siteUrl, t.number);
      const qrSvg = t.active ? await generateTableQrSvg(qrUrl) : "";
      return { ...t, qrUrl, qrSvg };
    }),
  );

  return (
    <TablesManager
      cafeName={cafe?.name ?? "TableTap"}
      siteUrlConfigured={Boolean(siteUrl?.trim())}
      tables={tables}
    />
  );
}

export default function TablesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading tables...</p>}>
      <TablesContent />
    </Suspense>
  );
}
