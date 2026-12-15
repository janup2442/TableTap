import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { OrderTracker } from "@/components/orders/OrderTracker";
import { Card, buttonClasses } from "@/components/ui";
import { loadPublicOrderByToken } from "@/lib/orders/readOrder";

async function OrderLoader({
  paramsPromise,
}: {
  paramsPromise: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await paramsPromise;
  const result = await loadPublicOrderByToken(token);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main className="flex min-h-full flex-1 items-center justify-center bg-page px-4 py-12">
        <Card className="max-w-md text-center">
          <h1 className="text-xl font-bold text-ink">
            Couldn&apos;t load order status
          </h1>
          <p className="mt-2 text-sm text-muted">
            We couldn&apos;t reach the order service right now. Please try again
            in a moment.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              href={`/order/${encodeURIComponent(token)}`}
              className={buttonClasses("primary")}
            >
              Retry
            </Link>
            <Link
              href="/orders"
              className={buttonClasses("outline")}
            >
              My orders
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  return <OrderTracker initialOrder={result.order} />;
}

export default function OrderPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-3xl px-4 py-8">
          <Card>
            <p className="text-sm text-muted">Loading order status...</p>
          </Card>
        </div>
      }
    >
      <OrderLoader paramsPromise={params} />
    </Suspense>
  );
}
