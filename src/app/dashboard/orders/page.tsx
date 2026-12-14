import { Suspense } from "react";
import { connection } from "next/server";
import { Card } from "@/components/ui";
import { AcceptingOrdersToggle } from "@/components/dashboard/AcceptingOrdersToggle";
import { requirePageSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Orders | TableTap",
};

async function OrdersContent() {
  await connection();
  await requirePageSession();
  const supabase = await createClient();
  const { data: cafe } = await supabase
    .from("cafe")
    .select("accepting_orders")
    .limit(1)
    .maybeSingle();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-ink">Orders</h1>
        <p className="text-sm text-muted">
          Live kitchen queue will appear here once ordering is enabled.
        </p>
      </div>

      <Card accent>
        <AcceptingOrdersToggle initialValue={cafe?.accepting_orders ?? true} />
      </Card>

      <Card>
        <p className="text-sm text-muted">
          No orders yet. The live order queue is built in MVP task 8.
        </p>
      </Card>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading orders...</p>}>
      <OrdersContent />
    </Suspense>
  );
}
