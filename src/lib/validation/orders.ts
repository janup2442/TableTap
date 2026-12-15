import { z } from "zod";

export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

export const orderItemInputSchema = z.object({
  menuItemId: z.string().uuid("Invalid menu item."),
  quantity: z
    .number()
    .int("Quantity must be a whole number.")
    .min(1, "Minimum quantity is 1.")
    .max(20, "Maximum quantity per item is 20."),
});

export const createOrderSchema = z
  .object({
    type: z.enum(["dine_in", "pickup"]),
    tableNumber: z.number().int().min(1).max(999).nullable().optional(),
    paymentMethod: z.enum(["online", "cash"]),
    customerName: z
      .string()
      .trim()
      .min(2, "Enter your name (2 to 60 characters).")
      .max(60, "Name must be 60 characters or fewer."),
    customerPhone: z
      .string()
      .trim()
      .regex(INDIAN_MOBILE_REGEX, "Enter a valid 10-digit Indian mobile number."),
    items: z
      .array(orderItemInputSchema)
      .min(1, "Add at least one item to place an order.")
      .max(50, "Too many items in one order."),
    website: z.string().optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.type === "pickup") {
      if (data.paymentMethod !== "online") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["paymentMethod"],
          message: "Pickup orders require online payment.",
        });
      }
      if (data.tableNumber != null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["tableNumber"],
          message: "Pickup orders cannot specify a table number.",
        });
      }
    } else if (data.tableNumber == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tableNumber"],
        message: "Table number is required for dine-in orders.",
      });
    }
  });

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const staffStatusTransitionSchema = z
  .object({
    toStatus: z.enum([
      "accepted",
      "rejected",
      "preparing",
      "ready",
      "completed",
    ]),
    rejectReason: z
      .string()
      .trim()
      .max(200, "Reject reason must be 200 characters or fewer.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.toStatus === "rejected" &&
      (!data.rejectReason || data.rejectReason.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectReason"],
        message: "Please enter a short reason for rejecting this order.",
      });
    }
  });

export type StaffStatusTransitionInput = z.infer<
  typeof staffStatusTransitionSchema
>;
