import { z } from "zod";

// POST /payments/checkout — same shape as POST /orders: which listing
// to buy and where to ship it. Price, buyer, seller and status all
// come from the server side.
export { orderCreateSchema as checkoutSchema } from "../order/order.validation.js";

// GET /payments/my, /sales, / — pagination like the order lists.
export const paymentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const adminPaymentListQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["pending", "paid", "refunded", "failed"]).optional(),
  minAmount: z.coerce.number().min(0).optional(),
  maxAmount: z.coerce.number().min(0).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
