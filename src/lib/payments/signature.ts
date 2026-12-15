import crypto from "node:crypto";

function constantTimeHexEqual(expectedHex: string, actualHex: string): boolean {
  const normalizedActual = actualHex.trim().toLowerCase();
  const normalizedExpected = expectedHex.trim().toLowerCase();
  if (normalizedActual.length === 0 || normalizedExpected.length === 0) {
    return false;
  }
  const expectedBuf = Buffer.from(normalizedExpected, "utf8");
  const actualBuf = Buffer.from(normalizedActual, "utf8");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Verifies Razorpay Checkout callback signature:
 * `HMAC_SHA256("${orderId}|${paymentId}", keySecret)` (Requirement 7.1).
 */
export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean {
  if (
    !params.orderId ||
    !params.paymentId ||
    !params.signature ||
    !params.secret
  ) {
    return false;
  }
  const digest = crypto
    .createHmac("sha256", params.secret)
    .update(`${params.orderId}|${params.paymentId}`, "utf8")
    .digest("hex");
  return constantTimeHexEqual(digest, params.signature);
}

/**
 * Verifies Razorpay webhook `x-razorpay-signature` over the raw JSON request
 * body using `RAZORPAY_WEBHOOK_SECRET` (Requirement 7.2).
 */
export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signature: string;
  secret: string;
}): boolean {
  if (!params.rawBody || !params.signature || !params.secret) {
    return false;
  }
  const digest = crypto
    .createHmac("sha256", params.secret)
    .update(params.rawBody, "utf8")
    .digest("hex");
  return constantTimeHexEqual(digest, params.signature);
}
