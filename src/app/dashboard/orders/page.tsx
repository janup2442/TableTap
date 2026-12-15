import { Suspense } from "react";
import { connection } from "next/server";
import { Card } from "@/components/ui";
import { AcceptingOrdersToggle } from "@/components/dashboard/AcceptingOrdersToggle";
import { StaffOrdersQueue } from "@/components/dashboard/StaffOrdersQueue";
import { requirePageSession } from "@/lib/auth";
import { loadStaffOrders } from "@/lib/orders/staffOrders";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Orders | TableTap",
};

async function OrdersContent() {
  await connection();
  const session = await requirePageSession();
  const supabase = await createClient();

  const [cafeRes, queueRes] = await Promise.all([
    supabase.from("cafe").select("accepting_orders").limit(1).maybeSingle(),
    loadStaffOrders(supabase),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-ink">Orders</h1>
        <p className="text-sm text-muted">
          Live kitchen queue — New, Preparing, Ready, and Completed today.
        </p>
      </div>

      <Card accent>
        <AcceptingOrdersToggle
          initialValue={cafeRes.data?.accepting_orders ?? true}
        />
      </Card>

      {queueRes.ok ? (
        <StaffOrdersQueue
          initialOrders={queueRes.orders}
          role={session.role}
        />
      ) : (
        <Card className="border-danger bg-danger-soft">
          <p className="text-sm font-medium text-danger">
            Couldn&apos;t load the order queue right now. Please refresh.
          </p>
        </Card>
      )}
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
