import { z } from "zod";

// POST /reviews — rating 1 to 5 with an optional comment.
export const reviewCreateSchema = z.object({
  orderId: z.string().min(1, "orderId is required"),
  rating: z
    .number()
    .int()
    .min(1, "Rating must be at least 1")
    .max(5, "Rating cannot exceed 5"),
  comment: z.string().trim().max(2000).optional().default(""),
});

// GET /reviews, GET /reviews/my, GET /reviews/seller/:sellerId —
// pagination like the other lists.
export const reviewListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const adminReviewListQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
