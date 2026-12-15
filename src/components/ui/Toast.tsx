"use client";

import { useEffect } from "react";
import { cn } from "./cn";

export type ToastTone = "success" | "danger" | "neutral";

const tones: Record<ToastTone, string> = {
  success: "border-success/30 bg-success-soft text-success",
  danger: "border-danger/30 bg-danger-soft text-danger",
  neutral: "border-line bg-surface text-ink",
};

/** Brief floating feedback banner positioned above the mobile bottom tab bar. */
export function Toast({
  message,
  tone = "neutral",
  onDismiss,
  durationMs = 3500,
}: {
  message: string | null;
  tone?: ToastTone;
  onDismiss: () => void;
  durationMs?: number;
}) {
  useEffect(() => {
    if (!message || durationMs <= 0) return;
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, durationMs, onDismiss]);

  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fixed right-4 bottom-20 left-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-md md:bottom-6 md:left-auto",
        tones[tone],
      )}
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="min-h-11 px-2 text-xs font-semibold underline"
      >
        Dismiss
      </button>
    </div>
  );
}
