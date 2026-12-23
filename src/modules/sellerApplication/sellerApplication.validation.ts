import { z } from "zod";

// POST /seller-applications — a logged-in user applies to become a seller.
export const applicationCreateSchema = z.object({
  businessName: z.string().trim().min(2, "Business name is too short"),
  businessDescription: z
    .string()
    .trim()
    .min(1, "Describe your business")
    .max(1000),
  phone: z.string().trim().max(20).optional(),
});

// PATCH /seller-applications/:id — the admin decision.
export const applicationDecisionSchema = z.object({
  status: z.enum(["approved", "rejected"], {
    message: "status must be approved or rejected",
  }),
});

// GET /seller-applications — admin list filters.
export const applicationListQuerySchema = z.object({
  status: z
    .enum(["pending", "approved", "rejected"], {
      message: "status must be pending, approved or rejected",
    })
    .optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
