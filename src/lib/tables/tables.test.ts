// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createTableSchema, renameTableSchema } from "@/lib/validation/tables";
import {
  buildPrintableQrSheetHtml,
  buildTableQrUrl,
  DEFAULT_SITE_URL,
  generateTableQrSvg,
  resolveTableDeleteStrategy,
} from "./qr";

describe("table validation", () => {
  it("accepts positive table numbers and optional labels", () => {
    expect(createTableSchema.safeParse({ number: "5", label: " Window " })).toEqual({
      success: true,
      data: { number: 5, label: "Window" },
    });
    expect(createTableSchema.safeParse({ number: 1, label: "   " })).toEqual({
      success: true,
      data: { number: 1, label: null },
    });
  });

  it("rejects zero, negative, or non-integer table numbers", () => {
    expect(createTableSchema.safeParse({ number: 0, label: "" }).success).toBe(false);
    expect(createTableSchema.safeParse({ number: -2, label: "" }).success).toBe(false);
    expect(createTableSchema.safeParse({ number: 1.5, label: "" }).success).toBe(false);
    expect(renameTableSchema.safeParse({ label: "x".repeat(41) }).success).toBe(false);
  });
});

describe("QR URL and SVG generation", () => {
  it("builds /t/<number> using NEXT_PUBLIC_SITE_URL or default production URL", () => {
    expect(buildTableQrUrl("https://tabletap-psi.vercel.app/", 5)).toBe(
      "https://tabletap-psi.vercel.app/t/5",
    );
    expect(buildTableQrUrl(undefined, 12)).toBe(`${DEFAULT_SITE_URL}/t/12`);
  });

  it("generates an SVG QR code for a table URL", async () => {
    const svg = await generateTableQrSvg("https://tabletap-psi.vercel.app/t/3");
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
  });
});

describe("resolveTableDeleteStrategy", () => {
  it("deactivates tables with orders and deletes tables without orders", () => {
    expect(resolveTableDeleteStrategy(0)).toBe("delete");
    expect(resolveTableDeleteStrategy(1)).toBe("deactivate");
    expect(resolveTableDeleteStrategy(15)).toBe("deactivate");
  });
});

describe("buildPrintableQrSheetHtml", () => {
  it("escapes cafe text and embeds each active table QR card", () => {
    const html = buildPrintableQrSheetHtml("Brew & Bite", [
      {
        number: 3,
        label: "Window <1>",
        qrUrl: "https://tabletap-psi.vercel.app/t/3",
        qrSvg: "<svg><rect/></svg>",
      },
    ]);
    expect(html).toContain("Brew &amp; Bite");
    expect(html).toContain("Table 3");
    expect(html).toContain("Window &lt;1&gt;");
    expect(html).toContain("<svg><rect/></svg>");
    expect(html).toContain("@media print");
  });
});
