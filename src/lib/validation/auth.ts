import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(120, "Email is too long.");

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(72, "Password must be 72 characters or fewer.");

export const setupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  cafeName: z
    .string()
    .trim()
    .min(1, "Café name is required.")
    .max(80, "Café name must be 80 characters or fewer."),
  address: z
    .string()
    .trim()
    .max(300, "Address must be 300 characters or fewer.")
    .default(""),
  phone: z
    .string()
    .trim()
    .min(1, "Café phone is required.")
    .max(30, "Phone must be 30 characters or fewer."),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required.").max(72, "Password is too long."),
  next: z.string().optional(),
});

export const cafeSettingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Café name is required.")
    .max(80, "Café name must be 80 characters or fewer."),
  address: z
    .string()
    .trim()
    .max(300, "Address must be 300 characters or fewer.")
    .default(""),
  phone: z
    .string()
    .trim()
    .min(1, "Café phone is required.")
    .max(30, "Phone must be 30 characters or fewer."),
  baseMinutes: z.coerce
    .number()
    .int("Base minutes must be a whole number.")
    .min(1, "Base wait must be between 1 and 120 minutes.")
    .max(120, "Base wait must be between 1 and 120 minutes."),
  perOrderMinutes: z.coerce
    .number()
    .int("Per-order minutes must be a whole number.")
    .min(0, "Per-order wait must be between 0 and 60 minutes.")
    .max(60, "Per-order wait must be between 0 and 60 minutes."),
});

export const staffLoginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const acceptingOrdersSchema = z.object({
  acceptingOrders: z.boolean(),
});
