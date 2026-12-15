import { Suspense } from "react";
import { connection } from "next/server";
import { Card } from "@/components/ui";
import { ForbiddenView } from "@/components/dashboard/ForbiddenView";
import { requirePageSession } from "@/lib/auth";
import { findStaffEmail } from "@/lib/auth/staffLogin";
import { createClient } from "@/lib/supabase/server";
import { SettingsForms } from "./SettingsForms";

export const metadata = {
  title: "Settings | TableTap",
};

async function SettingsContent() {
  await connection();
  const session = await requirePageSession();
  if (session.role !== "owner") {
    return <ForbiddenView />;
  }

  const supabase = await createClient();
  const [{ data: cafe }, staffEmail] = await Promise.all([
    supabase
      .from("cafe")
      .select("name, address, phone, logo_path, base_minutes, per_order_minutes, accepting_orders")
      .limit(1)
      .maybeSingle(),
    findStaffEmail(),
  ]);

  if (!cafe) {
    return (
      <Card>
        <p className="text-sm text-muted">Café profile not found.</p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold text-ink">Settings</h1>
        <p className="text-sm text-muted">
          Manage your café profile, wait estimates, and shared staff login.
        </p>
      </div>

      <SettingsForms
        cafe={{
          name: cafe.name,
          address: cafe.address,
          phone: cafe.phone,
          logoPath: cafe.logo_path,
          baseMinutes: cafe.base_minutes,
          perOrderMinutes: cafe.per_order_minutes,
          acceptingOrders: cafe.accepting_orders,
        }}
        initialStaffEmail={staffEmail}
      />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading settings...</p>}>
      <SettingsContent />
    </Suspense>
  );
}
