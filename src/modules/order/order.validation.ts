import { z } from "zod";

// POST /orders — a buyer places an order for an approved listing.
// buyerId, sellerId, price snapshot and status are decided by the server.
export const orderCreateSchema = z.object({
  listingId: z.string().min(1, "listingId is required"),
  shippingAddress: z
    .string()
    .trim()
    .min(5, "Shipping address is too short")
    .max(500),
});
