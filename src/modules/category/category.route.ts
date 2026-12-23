import { Router } from "express";

import { catchAsync } from "../../utils/catchAsync.js";
import { getCategories } from "./category.controller.js";

export const categoryRouter = Router();

// Public: every category, sorted by name.
categoryRouter.get("/", catchAsync(getCategories));
