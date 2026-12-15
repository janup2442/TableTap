import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { Card } from "@/components/ui";
import type { OrderMode } from "@/lib/cart/cart";
import { loadPublicMenuData, parseTableNumberParam } from "@/lib/menu/public";

async function CheckoutLoader({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ mode?: string; table?: string }>;
}) {
  await connection();
  const params = await searchParamsPromise;

  const isDineIn = params.mode === "dine_in";
  let mode: OrderMode = { type: "pickup" };
  let parsedTableNumber: number | null = null;

  if (isDineIn) {
    const parsed = parseTableNumberParam(params.table ?? "");
    if (!parsed) {
      notFound();
    }
    parsedTableNumber = parsed;
    mode = { type: "dine_in", tableNumber: parsed };
  }

  const result = await loadPublicMenuData(parsedTableNumber);
  if (result.status === "table_not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <CheckoutForm
        mode={mode}
        cafe={null}
        table={null}
        items={[]}
        menuUnavailable
      />
    );
  }

  return (
    <CheckoutForm
      mode={mode}
      cafe={result.cafe}
      table={result.table}
      items={result.items}
    />
  );
}

export default function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; table?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-5xl px-4 py-8">
          <Card>
            <p className="text-sm text-muted">Loading checkout...</p>
          </Card>
        </div>
      }
    >
      <CheckoutLoader searchParamsPromise={searchParams} />
    </Suspense>
  );
}
