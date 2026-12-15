import crypto from "node:crypto";

/** Generates a 256-bit (43-char base64url) secret token for customer order access. */
export function generateOrderToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function isValidOrderToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{32,128}$/.test(token);
}
