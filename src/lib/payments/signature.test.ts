// @vitest-environment node
import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "./signature";

function sign(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

describe("verifyRazorpayPaymentSignature", () => {
  const secret = "rzp_test_secret_123";
  const orderId = "order_ABC123";
  const paymentId = "pay_XYZ789";

  it("accepts a valid HMAC-SHA256 payment signature", () => {
    const signature = sign(`${orderId}|${paymentId}`, secret);
    expect(
      verifyRazorpayPaymentSignature({ orderId, paymentId, signature, secret }),
    ).toBe(true);
  });

  it("rejects tampered payloads, wrong secrets, and malformed lengths", () => {
    const signature = sign(`${orderId}|${paymentId}`, secret);
    expect(
      verifyRazorpayPaymentSignature({
        orderId: "order_TAMPERED",
        paymentId,
        signature,
        secret,
      }),
    ).toBe(false);
    expect(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature,
        secret: "wrong_secret",
      }),
    ).toBe(false);
    expect(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: "short",
        secret,
      }),
    ).toBe(false);
    expect(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: "",
        secret,
      }),
    ).toBe(false);
  });
});

describe("verifyRazorpayWebhookSignature", () => {
  const secret = "whsec_test_999";
  const rawBody = '{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_1"}}}}';

  it("accepts a valid webhook HMAC over raw JSON body", () => {
    const signature = sign(rawBody, secret);
    expect(
      verifyRazorpayWebhookSignature({ rawBody, signature, secret }),
    ).toBe(true);
  });

  it("rejects tampered JSON whitespace or wrong secret", () => {
    const signature = sign(rawBody, secret);
    expect(
      verifyRazorpayWebhookSignature({
        rawBody: `${rawBody} `,
        signature,
        secret,
      }),
    ).toBe(false);
    expect(
      verifyRazorpayWebhookSignature({
        rawBody,
        signature,
        secret: "wrong_whsec",
      }),
    ).toBe(false);
  });
});
