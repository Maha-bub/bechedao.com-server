import type { Request, Response } from "express";

import { parse, parseId } from "../../middlewares/validate.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createCategory as createCategoryService,
  deleteCategory,
  listCategories,
  updateCategory,
} from "./category.service.js";
import { categoryListQuerySchema } from "./category.validation.js";

export const getCategories = async (req: Request, res: Response) => {
  const query = parse(categoryListQuerySchema, req.query, "Invalid query");
  const { items, total } = await listCategories(query);
  sendResponse(res, 200, "Categories fetched", items, {
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  });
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
