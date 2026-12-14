"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./Button";
import { cn } from "./cn";

/**
 * Accessible bottom sheet on phones and centered modal on sm+ screens,
 * built on the native `<dialog>` element using theme tokens only.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
      }
    } else if (dialog.open || dialog.hasAttribute("open")) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          onClose();
        }
      }}
      className={cn(
        "m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 text-ink shadow-xl",
        "backdrop:bg-ink/40",
        "sm:m-auto sm:max-w-lg sm:rounded-xl",
        className,
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3">
        <h2 id={titleId} className="text-lg font-bold text-ink">
          {title}
        </h2>
        <Button type="button" variant="ghost" onClick={onClose} aria-label="Close dialog">
          Close
        </Button>
      </div>
      {open ? children : null}
    </dialog>
  );
}
