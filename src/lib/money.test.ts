// @vitest-environment node
import { describe, expect, it } from "vitest";
import { formatPaise, rupeesToPaise } from "./money";

describe("formatPaise", () => {
  it("formats paise as rupees with two decimals", () => {
    expect(formatPaise(17250)).toBe("₹172.50");
    expect(formatPaise(0)).toBe("₹0.00");
    expect(formatPaise(5)).toBe("₹0.05");
  });

  it("uses Indian digit grouping", () => {
    expect(formatPaise(12345678)).toBe("₹1,23,456.78");
  });

  it("rejects non-integer paise", () => {
    expect(() => formatPaise(10.5)).toThrow(TypeError);
  });
});

describe("rupeesToPaise", () => {
  it.each([
    ["172", 17200],
    ["172.5", 17250],
    ["172.05", 17205],
    [" 1,172.50 ", 117250],
    ["0", 0],
  ])("parses %s", (input, paise) => {
    expect(rupeesToPaise(input)).toBe(paise);
  });

  it.each(["", "abc", "-5", "1.234", "1e3", "12345678"])("rejects %s", (input) => {
    expect(rupeesToPaise(input)).toBeNull();
  });
});
