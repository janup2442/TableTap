import QRCode from "qrcode";

export const DEFAULT_SITE_URL = "https://tabletap-psi.vercel.app";

/** Builds the customer-facing QR destination URL for a table number. */
export function buildTableQrUrl(siteUrl: string | undefined, tableNumber: number): string {
  const base = (siteUrl?.trim() || DEFAULT_SITE_URL).replace(/\/+$/, "");
  return `${base}/t/${tableNumber}`;
}

/**
 * Generates an inline SVG QR code for a table URL so it prints crisply
 * without external image requests.
 */
export async function generateTableQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    margin: 1,
    width: 200,
    errorCorrectionLevel: "M",
  });
}

/** Tables with past orders are deactivated instead of deleted to preserve history. */
export function resolveTableDeleteStrategy(orderCount: number): "delete" | "deactivate" {
  return orderCount > 0 ? "deactivate" : "delete";
}
