import { z } from "zod";

export const conditionEnum = z.enum(
  ["new", "like-new", "used", "refurbished"],
  { message: "condition must be new, like-new, used or refurbished" },
);

// GET /listings — search, filters, sort and pagination (section 2.6).
export const listingQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  condition: conditionEnum.optional(),
  location: z.string().trim().max(100).optional(),
  sort: z
    .enum(["price_asc", "price_desc", "newest", "popular"], {
      message: "sort must be price_asc, price_desc, newest or popular",
    })
    .default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(9),
});

// GET /listings/mine — a seller's own listing management list.
export const myListingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// POST /listings — a seller creates a listing (starts as pending).
export const listingCreateSchema = z.object({
  title: z.string().trim().min(3, "Title is too short").max(120),
  description: z.string().trim().min(1, "Description is required").max(5000),
  price: z.number().min(0, "Price cannot be negative").max(100_000_000),
  condition: conditionEnum,
  location: z.string().trim().min(2, "Location is required").max(100),
  category: z.string().trim().min(2, "Category is required").max(100),
  images: z
    .array(z.string().trim().min(1))
    .min(1, "At least one image is required")
    .max(10),
});

// PATCH /listings/:id — owner edits; every field optional.
export const listingUpdateSchema = listingCreateSchema.partial();

// GET /listings/admin — admin management list.
export const adminListingsQuerySchema = z.object({
  status: z
    .enum(["pending", "approved", "sold", "rejected"], {
      message: "status must be pending, approved, sold or rejected",
    })
    .optional(),
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
  sellerId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// PATCH /listings/:id/status — the admin review decision.
export const listingStatusSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("approved") }),
  z.object({
    status: z.literal("rejected"),
    reason: z.string().trim().min(3, "Provide a rejection reason").max(500),
  }),
  z.object({ status: z.literal("sold") }),
]);

// PATCH /listings/:id/feature — { featured } defaults to true.
export const featureSchema = z.object({
  featured: z.boolean().default(true),
});
