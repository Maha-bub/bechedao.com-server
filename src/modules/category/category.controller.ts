import type { Request, Response } from "express";

import { sendResponse } from "../../utils/sendResponse.js";
import { listCategories } from "./category.service.js";

export const getCategories = async (_req: Request, res: Response) => {
  const categories = await listCategories();
  sendResponse(res, 200, "Categories fetched", categories);
};
