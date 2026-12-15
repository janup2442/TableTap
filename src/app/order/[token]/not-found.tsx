import Link from "next/link";
import { Card, buttonClasses } from "@/components/ui";

export default function OrderNotFound() {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-page px-4 py-12">
      <Card className="max-w-md text-center">
        <h1 className="text-xl font-bold text-ink">Order not found</h1>
        <p className="mt-2 text-sm text-muted">
          That order link isn&apos;t valid or no longer exists. Check your saved
          orders on this device or start a new order.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link href="/orders" className={buttonClasses("primary")}>
            My orders
          </Link>
          <Link href="/" className={buttonClasses("outline")}>
            Browse menu
          </Link>
        </div>
      </Card>
    </main>
  );
}
