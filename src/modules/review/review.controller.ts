import type { Request, Response } from "express";

import { sendResponse } from "../../utils/sendResponse.js";
import { getFeaturedReviews } from "./review.service.js";

export const getFeatured = async (_req: Request, res: Response) => {
  const reviews = await getFeaturedReviews();
  sendResponse(res, 200, "Featured reviews fetched", reviews);
};
