import "server-only";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

export class RazorpayApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "RazorpayApiError";
    this.status = status;
  }
}

function getRazorpayCredentials(): { keyId: string; keySecret: string } {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new RazorpayApiError(500, "Razorpay API keys are not configured.");
  }
  return { keyId, keySecret };
}

export function getRazorpayPublicKeyId(): string | null {
  return process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || null;
}

export function getRazorpayKeySecret(): string | null {
  return process.env.RAZORPAY_KEY_SECRET?.trim() || null;
}

export function getRazorpayWebhookSecret(): string | null {
  return process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || null;
}

async function razorpayRequest<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { keyId, keySecret } = getRazorpayCredentials();
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

  const res = await fetch(`${RAZORPAY_API_BASE}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new RazorpayApiError(
      res.status,
      `Razorpay API returned HTTP ${res.status}`,
    );
  }

  return (await res.json()) as T;
}

export type RazorpayOrderResponse = {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
};

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  return razorpayRequest<RazorpayOrderResponse>("/orders", {
    amount: params.amountPaise,
    currency: "INR",
    receipt: params.receipt,
    ...(params.notes ? { notes: params.notes } : {}),
  });
}

export type RazorpayRefundResponse = {
  id: string;
  payment_id: string;
  amount: number;
  status: string;
};

export async function createRazorpayRefund(params: {
  paymentId: string;
  amountPaise?: number;
  notes?: Record<string, string>;
}): Promise<RazorpayRefundResponse> {
  return razorpayRequest<RazorpayRefundResponse>(
    `/payments/${encodeURIComponent(params.paymentId)}/refund`,
    {
      ...(params.amountPaise != null ? { amount: params.amountPaise } : {}),
      ...(params.notes ? { notes: params.notes } : {}),
    },
  );
}
