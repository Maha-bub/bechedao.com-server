import { z } from "zod";

// POST /categories — admin creates a category.
export const categoryCreateSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  image: z.string().trim().min(1).optional(),
  description: z.string().trim().max(500).optional(),
});

// PATCH /categories/:id — every field optional.
export const categoryUpdateSchema = categoryCreateSchema.partial();
