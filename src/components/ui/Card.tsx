import type { HTMLAttributes } from "react";
import { cn } from "./cn";

/** White card on the grey page. `accent` adds the thin indigo bar on the left. */
export function Card({
  className,
  accent = false,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { accent?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-xl border border-line bg-surface p-4",
        accent && "border-l-4 border-l-primary",
        className,
      )}
      {...rest}
    />
  );
}
