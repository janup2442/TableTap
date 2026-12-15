import Link from "next/link";
import { Card, buttonClasses } from "@/components/ui";

export default function CheckoutNotFound() {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-page px-4 py-12">
      <Card className="max-w-md text-center">
        <h1 className="text-xl font-bold text-ink">Table not found</h1>
        <p className="mt-2 text-sm text-muted">
          That table isn&apos;t active right now. Scan the QR code at your table
          or place a counter pickup order instead.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link href="/" className={buttonClasses("primary")}>
            Order for pickup
          </Link>
        </div>
      </Card>
    </main>
  );
}
