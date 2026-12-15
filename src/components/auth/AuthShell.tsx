import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { Card } from "@/components/ui";

/**
 * Split-screen layout for /login and /setup:
 * - Phones: short indigo header with Logo light + white form card below.
 * - Laptops (lg+): indigo brand panel on the left, white form panel on the right.
 */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-page lg:grid lg:grid-cols-2">
      {/* Indigo brand header (mobile) / left panel (laptop) */}
      <aside className="relative overflow-hidden bg-primary px-6 py-8 text-on-primary lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="relative z-10 flex flex-col gap-4">
          <Logo light />
          <div className="mt-2 max-w-md">
            <h1 className="text-2xl font-bold tracking-tight lg:text-4xl">{title}</h1>
            <p className="mt-2 text-sm opacity-90 lg:text-base">{subtitle}</p>
          </div>
        </div>

        {/* Decorative geometric accents (non-text, theme tokens only) */}
        <div
          aria-hidden="true"
          className="pointer-events-none mt-8 hidden items-center gap-4 lg:flex"
        >
          <span className="size-10 rounded-full bg-accent-coral" />
          <span className="size-10 rounded-xl bg-accent-lime" />
          <span className="size-10 rounded-tr-3xl rounded-bl-3xl bg-accent-yellow" />
          <span className="h-10 w-24 rounded-full bg-accent-peach opacity-90" />
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex flex-1 items-start justify-center px-4 py-6 lg:items-center lg:bg-surface lg:p-12">
        <Card className="w-full max-w-md lg:border-0 lg:p-0">{children}</Card>
      </main>
    </div>
  );
}
