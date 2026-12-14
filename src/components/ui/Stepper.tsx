"use client";

import { cn } from "./cn";

type Props = {
  /** Item name, used in button labels ("Add one Masala Chai"). */
  itemName: string;
  quantity: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  className?: string;
};

/**
 * HungerBox-style "Add" pill that turns into a "− 1 +" stepper.
 * At quantity 0 it shows "Add". Going below `min` + 1 calls onChange(0) to remove.
 */
export function Stepper({ itemName, quantity, onChange, min = 0, max = 20, className }: Props) {
  const pill =
    "inline-flex h-11 items-center rounded-lg bg-primary-soft text-primary font-semibold " +
    "focus-within:ring-2 focus-within:ring-primary";

  if (quantity <= 0) {
    return (
      <button
        type="button"
        onClick={() => onChange(1)}
        aria-label={`Add ${itemName}`}
        className={cn(pill, "min-w-24 justify-center px-4 hover:bg-primary-soft-hover", className)}
      >
        Add
      </button>
    );
  }

  const button = "flex h-11 w-11 items-center justify-center text-lg hover:bg-primary-soft-hover rounded-lg";

  return (
    <div className={cn(pill, className)} role="group" aria-label={`${itemName} quantity`}>
      <button
        type="button"
        className={button}
        onClick={() => onChange(Math.max(min, quantity - 1))}
        aria-label={quantity === 1 ? `Remove ${itemName}` : `Remove one ${itemName}`}
      >
        −
      </button>
      <span className="min-w-6 text-center tabular-nums" aria-live="polite">
        {quantity}
      </span>
      <button
        type="button"
        className={cn(button, "disabled:opacity-40")}
        onClick={() => onChange(Math.min(max, quantity + 1))}
        disabled={quantity >= max}
        aria-label={`Add one ${itemName}`}
      >
        +
      </button>
    </div>
  );
}
