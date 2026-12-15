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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Builds a self-contained HTML file containing all active table QR cards so the
 * café owner can save it offline and print it anytime.
 */
export function buildPrintableQrSheetHtml(
  cafeName: string,
  tables: readonly { number: number; label: string | null; qrUrl: string; qrSvg: string }[],
): string {
  const safeCafe = escapeHtml(cafeName);
  const cards = tables
    .map(
      (t) => `
      <article class="card">
        <p class="cafe">${safeCafe}</p>
        <div class="qr">${t.qrSvg}</div>
        <p class="num">Table ${t.number}</p>
        ${t.label ? `<p class="label">${escapeHtml(t.label)}</p>` : ""}
        <p class="hint">Scan to view menu &amp; order</p>
        <p class="url">${escapeHtml(t.qrUrl)}</p>
      </article>`,
    )
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeCafe} - Table QR Codes</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; font-family: system-ui, -apple-system, sans-serif; color: #1c1b22; background: #fff; }
    .toolbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; gap: 12px; }
    .toolbar h1 { margin: 0; font-size: 20px; }
    .btn { padding: 10px 16px; border: 0; border-radius: 8px; background: #3b1a8f; color: #fff; font-weight: 600; cursor: pointer; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
    .card { break-inside: avoid; border: 1px solid #e6e4ee; border-radius: 12px; padding: 20px; text-align: center; }
    .cafe { margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #3b1a8f; }
    .qr { width: 180px; height: 180px; margin: 12px auto; }
    .qr svg { width: 100%; height: 100%; display: block; }
    .num { margin: 0; font-size: 22px; font-weight: 700; }
    .label { margin: 4px 0 0; font-size: 14px; color: #6b6878; }
    .hint { margin: 6px 0 0; font-size: 12px; color: #6b6878; }
    .url { margin: 4px 0 0; font-size: 10px; color: #6b6878; word-break: break-all; }
    @media print {
      body { padding: 0; }
      .toolbar { display: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <h1>${safeCafe} &mdash; Table QR Sheet</h1>
    <button class="btn" onclick="window.print()">Print / Save PDF</button>
  </div>
  <main class="grid">
    ${cards}
  </main>
</body>
</html>`;
}
