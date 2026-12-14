/** Money is stored as integer paise everywhere. These helpers convert at the edges. */

const formatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 17250 -> "₹172.50". Throws on non-integer input so float bugs surface early. */
export function formatPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw new TypeError(`paise must be an integer, got ${paise}`);
  }
  return formatter.format(paise / 100);
}

/**
 * Parses a rupee amount typed by the owner ("172", "172.5", "1,172.50") into paise.
 * Returns null for anything that is not a non-negative amount with at most 2 decimals.
 */
export function rupeesToPaise(input: string): number | null {
  const cleaned = input.trim().replace(/,/g, "");
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const rupees = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  return rupees * 100 + fraction;
}
