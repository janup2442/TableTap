import { z } from "zod";

export const tableNumberSchema = z.coerce
  .number()
  .int("Table number must be a whole number.")
  .min(1, "Table number must be at least 1.")
  .max(999, "Table number must be 999 or less.");

export const tableLabelSchema = z
  .string()
  .trim()
  .max(40, "Label must be 40 characters or fewer.")
  .transform((val) => (val.length > 0 ? val : null));

export const createTableSchema = z.object({
  number: tableNumberSchema,
  label: tableLabelSchema,
});

export const renameTableSchema = z.object({
  label: tableLabelSchema,
});
