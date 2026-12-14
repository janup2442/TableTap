import { cn } from "@/components/ui/cn";

/** TableTap mark: an indigo bowl with three accent dots, plus the name. Our own design. */
export function Logo({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-bold", className)}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <circle cx="10" cy="9" r="3" className="fill-accent-coral" />
        <rect x="14" y="5" width="5" height="5" rx="1" className="fill-accent-lime" />
        <path d="M22 11 25 6 28 11Z" className="fill-accent-yellow" />
        <path
          d="M3 14h26a13 13 0 0 1-26 0Z"
          className={light ? "fill-on-primary" : "fill-primary"}
        />
      </svg>
      <span className={cn("text-xl tracking-tight", light ? "text-on-primary" : "text-primary")}>
        TableTap
      </span>
    </span>
  );
}
