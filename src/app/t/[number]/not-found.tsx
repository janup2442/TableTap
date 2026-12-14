import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Card, buttonClasses } from "@/components/ui";

export default function TableNotFound() {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-page">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center px-4">
          <Logo />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-8">
        <Card accent className="flex flex-col gap-3">
          <h1 className="text-xl font-bold text-ink">Table not found</h1>
          <p className="text-sm text-muted">
            This table QR code is inactive or does not exist. Ask café staff for help, or
            browse the menu for pickup.
          </p>
          <div>
            <Link href="/" className={buttonClasses("primary")}>
              View pickup menu
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
