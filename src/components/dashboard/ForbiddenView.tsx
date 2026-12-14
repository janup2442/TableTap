import Link from "next/link";
import { Card, buttonClasses } from "@/components/ui";

export function ForbiddenView() {
  return (
    <Card accent className="mx-auto mt-6 flex max-w-md flex-col gap-3">
      <h1 className="text-xl font-bold text-ink">Not allowed</h1>
      <p className="text-sm text-muted">
        This section is only available to the café owner.
      </p>
      <div>
        <Link href="/dashboard/orders" className={buttonClasses("primary")}>
          Back to orders
        </Link>
      </div>
    </Card>
  );
}
