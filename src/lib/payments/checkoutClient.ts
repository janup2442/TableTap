"use client";

const CHECKOUT_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

export type RazorpayClientPayload = {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: string;
  timeoutSeconds: number;
};

export type RazorpaySuccessResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayInstance = {
  open: () => void;
  on: (event: string, handler: () => void) => void;
};

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

let scriptPromise: Promise<boolean> | null = null;

/**
 * Loads `https://checkout.razorpay.com/v1/checkout.js` lazily when an online
 * payment is opened (Design Doc: loaded only on checkout & order pages).
 */
export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  const w = window as unknown as { Razorpay?: RazorpayConstructor };
  if (w.Razorpay) return Promise.resolve(true);

  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${CHECKOUT_SCRIPT_SRC}"]`,
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(w.Razorpay)), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = CHECKOUT_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(Boolean(w.Razorpay));
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

export async function openRazorpayCheckout(params: {
  razorpay: RazorpayClientPayload;
  cafeName: string;
  orderNumber: number;
  prefill?: { name?: string; contact?: string };
  onSuccess: (response: RazorpaySuccessResponse) => void | Promise<void>;
  onDismiss?: () => void;
  onFailed?: () => void;
}): Promise<boolean> {
  const loaded = await loadRazorpayCheckoutScript();
  const w = window as unknown as { Razorpay?: RazorpayConstructor };
  if (!loaded || !w.Razorpay) {
    return false;
  }

  const rzp = new w.Razorpay({
    key: params.razorpay.keyId,
    amount: params.razorpay.amountPaise,
    currency: params.razorpay.currency,
    name: params.cafeName,
    description: `Order #${params.orderNumber}`,
    order_id: params.razorpay.orderId,
    timeout: Math.max(1, params.razorpay.timeoutSeconds),
    prefill: params.prefill,
    theme: { color: "#3b1a8f" },
    handler: (resp: RazorpaySuccessResponse) => {
      void params.onSuccess(resp);
    },
    modal: {
      ondismiss: () => {
        params.onDismiss?.();
      },
    },
  });

  rzp.on("payment.failed", () => {
    params.onFailed?.();
  });

  rzp.open();
  return true;
}
