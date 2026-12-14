import { cn } from "./cn";

/**
 * Indian food mark: green square with a dot for veg, red-brown square with a
 * triangle for non-veg. Shape differs too, so it does not rely on colour alone.
 */
export function VegMark({ veg, className }: { veg: boolean; className?: string }) {
  const label = veg ? "Vegetarian" : "Non-vegetarian";
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-2 bg-surface",
        veg ? "border-veg text-veg" : "border-nonveg text-nonveg",
        className,
      )}
    >
      {veg ? (
        <span className="size-2 rounded-full bg-current" />
      ) : (
        <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden="true">
          <path d="M5 1 9 9H1Z" fill="currentColor" />
        </svg>
      )}
    </span>
  );
}
