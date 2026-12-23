import { z } from "zod";

// PATCH /users/me — profile fields a user may edit themselves.
// role, sellerStatus, isBanned and wishlist are deliberately absent:
// they are managed by hooks, admins and the wishlist endpoints.
export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").optional(),
  phone: z.string().trim().max(20).optional(),
  address: z.string().trim().max(300).optional(),
  businessName: z.string().trim().max(100).optional(),
  businessDescription: z.string().trim().max(1000).optional(),
  image: z.string().trim().min(1).optional(),
});

// POST/DELETE /users/me/wishlist — both take the listing to toggle.
export const wishlistItemSchema = z.object({
  listingId: z.string().min(1, "listingId is required"),
});

// GET /users — admin list pagination.
export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// PATCH /users/:id/ban — { banned } defaults to true (ban).
export const banSchema = z.object({
  banned: z.boolean().default(true),
});
