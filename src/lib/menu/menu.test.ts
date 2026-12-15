// @vitest-environment node
import { describe, expect, it } from "vitest";
import { categorySchema, parseMenuItemInput } from "@/lib/validation/menu";
import { canDeleteCategory, computeReorderUpdates } from "./helpers";

const VALID_CAT_ID = "11111111-1111-4111-8111-111111111111";

describe("menu validation schemas", () => {
  it("validates category names (1 to 60 chars)", () => {
    expect(categorySchema.safeParse({ name: "  Hot Drinks  " }).success).toBe(true);
    expect(categorySchema.safeParse({ name: "   " }).success).toBe(false);
    expect(categorySchema.safeParse({ name: "x".repeat(61) }).success).toBe(false);
  });

  it("parses menu item fields and converts rupee price to paise", () => {
    const res = parseMenuItemInput({
      categoryId: VALID_CAT_ID,
      name: "Masala Chai",
      description: "Cardamom and ginger",
      priceRupees: "45.5",
      isVeg: true,
      available: true,
    });
    expect(res).toEqual({
      ok: true,
      data: {
        categoryId: VALID_CAT_ID,
        name: "Masala Chai",
        description: "Cardamom and ginger",
        pricePaise: 4550,
        isVeg: true,
        available: true,
      },
    });
  });

  it("rejects invalid price, long description, and bad category UUID", () => {
    const res = parseMenuItemInput({
      categoryId: "not-a-uuid",
      name: "",
      description: "a".repeat(301),
      priceRupees: "-10",
      isVeg: true,
      available: true,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.fieldErrors.categoryId).toBeDefined();
      expect(res.fieldErrors.name).toBeDefined();
      expect(res.fieldErrors.description).toBeDefined();
      expect(res.fieldErrors.priceRupees).toBeDefined();
    }
  });
});

describe("category delete guard", () => {
  it("refuses deleting a category that still has items", () => {
    expect(canDeleteCategory("Snacks", 2)).toEqual({
      allowed: false,
      error: 'Remove or move all 2 items in "Snacks" before deleting it.',
    });
    expect(canDeleteCategory("Snacks", 1)).toEqual({
      allowed: false,
      error: 'Remove or move all 1 item in "Snacks" before deleting it.',
    });
  });

  it("allows deleting an empty category", () => {
    expect(canDeleteCategory("Snacks", 0)).toEqual({ allowed: true });
  });
});

describe("computeReorderUpdates", () => {
  it("swaps adjacent items and normalizes sort_order", () => {
    expect(computeReorderUpdates(["a", "b", "c"], "b", "up")).toEqual([
      { id: "b", sortOrder: 0 },
      { id: "a", sortOrder: 1 },
      { id: "c", sortOrder: 2 },
    ]);
    expect(computeReorderUpdates(["a", "b", "c"], "b", "down")).toEqual([
      { id: "a", sortOrder: 0 },
      { id: "c", sortOrder: 1 },
      { id: "b", sortOrder: 2 },
    ]);
  });

  it("returns null at list boundaries or unknown ID", () => {
    expect(computeReorderUpdates(["a", "b"], "a", "up")).toBeNull();
    expect(computeReorderUpdates(["a", "b"], "b", "down")).toBeNull();
    expect(computeReorderUpdates(["a", "b"], "z", "up")).toBeNull();
  });
});
