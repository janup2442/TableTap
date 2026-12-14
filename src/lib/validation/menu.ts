import { z } from "zod";
import { rupeesToPaise } from "@/lib/money";

export const uuidSchema = z.string().uuid("Invalid identifier.");

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(60, "Category name must be 60 characters or fewer."),
});

export const menuItemSchema = z.object({
  categoryId: z.string().uuid("Select a valid category."),
  name: z
    .string()
    .trim()
    .min(1, "Item name is required.")
    .max(80, "Item name must be 80 characters or fewer."),
  description: z
    .string()
    .trim()
    .max(300, "Description must be 300 characters or fewer.")
    .default(""),
  priceRupees: z
    .string()
    .trim()
    .refine(
      (val) => rupeesToPaise(val) !== null,
      "Enter a valid price in rupees (e.g. 120 or 120.50).",
    ),
  isVeg: z.boolean(),
  available: z.boolean(),
});

export const availabilitySchema = z.object({
  available: z.boolean(),
});

export type ParsedMenuItemInput = {
  categoryId: string;
  name: string;
  description: string;
  pricePaise: number;
  isVeg: boolean;
  available: boolean;
};

/** Validates menu item fields and converts rupee input to integer paise. */
export function parseMenuItemInput(raw: {
  categoryId: string;
  name: string;
  description: string;
  priceRupees: string;
  isVeg: boolean;
  available: boolean;
}):
  | { ok: true; data: ParsedMenuItemInput }
  | { ok: false; error: string; fieldErrors: Record<string, string> } {
  const parsed = menuItemSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  const pricePaise = rupeesToPaise(parsed.data.priceRupees);
  if (pricePaise === null) {
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors: { priceRupees: "Enter a valid price in rupees." },
    };
  }

  return {
    ok: true,
    data: {
      categoryId: parsed.data.categoryId,
      name: parsed.data.name,
      description: parsed.data.description,
      pricePaise,
      isVeg: parsed.data.isVeg,
      available: parsed.data.available,
    },
  };
}
