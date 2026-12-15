"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { Badge, Button, cn } from "@/components/ui";
import type { UserRole } from "@/lib/auth/roles";
import { logoutAction } from "@/lib/auth/actions";

type NavItem = {
  href: string;
  label: string;
  roles: readonly UserRole[];
  icon: "orders" | "menu" | "tables" | "reports" | "settings";
};

const NAV_ITEMS: readonly NavItem[] = [
  { href: "/dashboard/orders", label: "Orders", roles: ["owner", "staff"], icon: "orders" },
  { href: "/dashboard/menu", label: "Menu", roles: ["owner", "staff"], icon: "menu" },
  { href: "/dashboard/tables", label: "Tables", roles: ["owner"], icon: "tables" },
  { href: "/dashboard/reports", label: "Reports", roles: ["owner"], icon: "reports" },
  { href: "/dashboard/settings", label: "Settings", roles: ["owner"], icon: "settings" },
];

function NavIcon({ name }: { name: NavItem["icon"] }) {
  switch (name) {
    case "orders":
      return (
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M9 5h6m-6 6h6m-6 4h4" />
        </svg>
      );
    case "menu":
      return (
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h10" />
        </svg>
      );
    case "tables":
      return (
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v6h-2zM14 18h2v2h-2z" />
        </svg>
      );
    case "reports":
      return (
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 19h16M7 16V9m5 7V5m5 11v-4" />
        </svg>
      );
    case "settings":
      return (
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      );
  }
}

export function DashboardShell({
  role,
  cafeName,
  logoPath,
  children,
}: {
  role: UserRole;
  cafeName: string;
  logoPath: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(role));

  return (
    <div className="flex min-h-full flex-1 flex-col bg-page print:block print:bg-surface md:flex-row">
      {/* Desktop/tablet side navigation */}
      <aside className="hidden print:hidden md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-r md:border-line md:bg-surface md:p-4">
        <div className="flex items-center justify-between gap-2 pb-4">
          <Link href="/dashboard/orders" className="min-w-0">
            <Logo />
          </Link>
          <Badge tone={role === "owner" ? "primary" : "neutral"}>
            {role === "owner" ? "Owner" : "Staff"}
          </Badge>
        </div>

        <div className="mb-4 flex items-center gap-2.5 rounded-lg border border-line bg-page px-3 py-2">
          {logoPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/media/${logoPath}`}
              alt={`${cafeName} logo`}
              width={28}
              height={28}
              className="size-7 rounded-md object-cover"
            />
          ) : null}
          <span className="truncate text-sm font-semibold text-ink">{cafeName}</span>
        </div>

        <nav aria-label="Dashboard" className="flex flex-1 flex-col gap-1">
          {visibleItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary-soft text-primary font-semibold"
                    : "text-ink hover:bg-page",
                )}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <form action={logoutAction} className="pt-4 border-t border-line">
          <Button type="submit" variant="outline" className="w-full">
            Sign out
          </Button>
        </form>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-surface px-4 print:hidden md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Link href="/dashboard/orders" className="shrink-0">
            <Logo />
          </Link>
          <Badge tone={role === "owner" ? "primary" : "neutral"}>
            {role === "owner" ? "Owner" : "Staff"}
          </Badge>
        </div>
        <form action={logoutAction}>
          <Button type="submit" variant="ghost" className="px-2 text-xs">
            Sign out
          </Button>
        </form>
      </header>

      {/* Main page content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 print:max-w-none print:p-0 md:px-8 md:py-8 md:pb-8">
        {children}
      </main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Dashboard tabs"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface print:hidden md:hidden"
      >
        {visibleItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium transition-colors",
                active ? "bg-primary-soft/60 text-primary font-semibold" : "text-muted",
              )}
            >
              <NavIcon name={item.icon} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
