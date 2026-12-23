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
