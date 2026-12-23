import { Router } from "express";

import { requireRole } from "../../middlewares/requireRole.js";
import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { createCategory, getCategories } from "./category.controller.js";
import { categoryCreateSchema } from "./category.validation.js";

export const categoryRouter = Router();

// Public: every category, sorted by name.
categoryRouter.get("/", catchAsync(getCategories));

// Admin only.
categoryRouter.post(
  "/",
  verifyToken,
  requireRole("admin"),
  validateBody(categoryCreateSchema),
  catchAsync(createCategory),
);
