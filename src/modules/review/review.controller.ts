import type { Request, Response } from "express";

import { parse } from "../../middlewares/validate.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { getFeaturedReviews, getReviewsForSeller } from "./review.service.js";
import { reviewListQuerySchema } from "./review.validation.js";

export const getFeatured = async (_req: Request, res: Response) => {
  const reviews = await getFeaturedReviews();
  sendResponse(res, 200, "Featured reviews fetched", reviews);
};

export const getSellerReviews = async (req: Request, res: Response) => {
  const { page, limit } = parse(
    reviewListQuerySchema,
    req.query,
    "Invalid query",
  );
  const { items, total } = await getReviewsForSeller(
    String(req.params.sellerId),
    page,
    limit,
  );
  sendResponse(res, 200, "Seller reviews fetched", items, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
};
