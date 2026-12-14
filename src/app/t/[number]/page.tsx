import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Logo } from "@/components/Logo";
import { PublicMenuView } from "@/components/menu/PublicMenuView";
import { Card } from "@/components/ui";
import { loadPublicMenuData, parseTableNumberParam } from "@/lib/menu/public";

export async function generateMetadata({ params }: PageProps<"/t/[number]">) {
  const { number } = await params;
  const tableNum = parseTableNumberParam(number);
  return {
    title: tableNum ? `Table ${tableNum} | TableTap` : "Table not found | TableTap",
  };
}

async function TableMenuGate({ params }: { params: Promise<{ number: string }> }) {
  await connection();
  const { number } = await params;
  const tableNum = parseTableNumberParam(number);
  if (tableNum === null) {
    notFound();
  }

  const data = await loadPublicMenuData(tableNum);
  if (data.status === "table_not_found") {
    notFound();
  }

  if (data.status !== "ready") {
    return (
      <div className="flex min-h-full flex-1 flex-col bg-page">
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-4">
            <Logo />
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
          <Card accent>
            <h1 className="text-xl font-bold text-ink">Table {tableNum}</h1>
            <p className="mt-1 text-sm text-muted">
              Menu is temporarily unavailable. Please refresh in a moment.
            </p>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <PublicMenuView
      mode={{ type: "dine_in", tableNumber: tableNum }}
      cafe={data.cafe}
      table={data.table}
      categories={data.categories}
      items={data.items}
    />
  );
}

export default function TableMenuPage({ params }: PageProps<"/t/[number]">) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-full flex-1 items-center justify-center bg-page p-6 text-sm text-muted">
          Loading table menu...
        </div>
      }
    >
      <TableMenuGate params={params} />
    </Suspense>
  );
}
