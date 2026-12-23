import type { Request, Response } from "express";

import { parseId } from "../../middlewares/validate.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createCategory as createCategoryService,
  deleteCategory,
  listCategories,
  updateCategory,
} from "./category.service.js";

export const getCategories = async (_req: Request, res: Response) => {
  const categories = await listCategories();
  sendResponse(res, 200, "Categories fetched", categories);
};

export const createCategory = async (req: Request, res: Response) => {
  const category = await createCategoryService(req.body);
  sendResponse(res, 201, "Category created", category);
};

export const updateCategoryById = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  const category = await updateCategory(id, req.body);
  sendResponse(res, 200, "Category updated", category);
};

export const removeCategory = async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  const category = await deleteCategory(id);
  sendResponse(res, 200, "Category deleted", category);
};
