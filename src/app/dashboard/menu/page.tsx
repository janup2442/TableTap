import { Suspense } from "react";
import { connection } from "next/server";
import { Card } from "@/components/ui";
import { requirePageSession } from "@/lib/auth";

export const metadata = {
  title: "Menu | TableTap",
};

async function MenuContent() {
  await connection();
  const session = await requirePageSession();

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">Menu</h1>
        <p className="text-sm text-muted">
          {session.role === "owner"
            ? "Manage categories, menu items, photos, and availability (MVP task 4)."
            : "Toggle item availability here once menu items are added (MVP task 4)."}
        </p>
      </div>

      <Card>
        <p className="text-sm text-muted">Menu management is coming next in MVP task 4.</p>
      </Card>
    </div>
  );
}

export default function MenuPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading menu...</p>}>
      <MenuContent />
    </Suspense>
  );
}
