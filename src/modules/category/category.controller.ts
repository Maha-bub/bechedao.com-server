import type { Request, Response } from "express";

import { sendResponse } from "../../utils/sendResponse.js";
import {
  createCategory as createCategoryService,
  listCategories,
} from "./category.service.js";

export const getCategories = async (_req: Request, res: Response) => {
  const categories = await listCategories();
  sendResponse(res, 200, "Categories fetched", categories);
};

export const createCategory = async (req: Request, res: Response) => {
  const category = await createCategoryService(req.body);
  sendResponse(res, 201, "Category created", category);
};
