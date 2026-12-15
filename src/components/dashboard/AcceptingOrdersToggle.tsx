"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button } from "@/components/ui";

export function AcceptingOrdersToggle({ initialValue }: { initialValue: boolean }) {
  const router = useRouter();
  const [accepting, setAccepting] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setError(null);
    const next = !accepting;
    setSaving(true);
    try {
      const res = await fetch("/api/staff/cafe/accepting-orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptingOrders: next }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        acceptingOrders?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setError(body.error ?? "Could not update order status.");
        return;
      }
      setAccepting(body.acceptingOrders ?? next);
      router.refresh();
    } catch {
      setError("Network error while updating order status.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-ink">New orders:</span>
          <Badge tone={accepting ? "success" : "warning"}>
            {accepting ? "Accepting orders" : "Paused"}
          </Badge>
        </div>
        <Button
          type="button"
          variant={accepting ? "outline" : "primary"}
          disabled={saving}
          onClick={toggle}
        >
          {saving ? "Saving..." : accepting ? "Pause orders" : "Resume orders"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
