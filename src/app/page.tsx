import { Suspense } from "react";
import { connection } from "next/server";
import { Logo } from "@/components/Logo";
import { PublicMenuView } from "@/components/menu/PublicMenuView";
import { Card } from "@/components/ui";
import { loadPublicMenuData } from "@/lib/menu/public";

async function PickupMenuGate() {
  await connection();
  const data = await loadPublicMenuData(null);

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
            <h1 className="text-xl font-bold text-ink">TableTap</h1>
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
      mode={{ type: "pickup" }}
      cafe={data.cafe}
      table={null}
      categories={data.categories}
      items={data.items}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-full flex-1 items-center justify-center bg-page p-6 text-sm text-muted">
          Loading menu...
        </div>
      }
    >
      <PickupMenuGate />
    </Suspense>
  );
}
