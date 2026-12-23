import { Router } from "express";

import { requireRole } from "../../middlewares/requireRole.js";
import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  createCategory,
  getCategories,
  removeCategory,
  updateCategoryById,
} from "./category.controller.js";
import { categoryCreateSchema, categoryUpdateSchema } from "./category.validation.js";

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

// Admin only. Renaming also updates listings that use the old name.
categoryRouter.patch(
  "/:id",
  verifyToken,
  requireRole("admin"),
  validateBody(categoryUpdateSchema),
  catchAsync(updateCategoryById),
);

// Admin only. Refused while listings still reference the category.
categoryRouter.delete(
  "/:id",
  verifyToken,
  requireRole("admin"),
  catchAsync(removeCategory),
);
