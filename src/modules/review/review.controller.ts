import type { Request, Response } from "express";

import { parse } from "../../middlewares/validate.js";
import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createReview,
  getFeaturedReviews,
  getMyReviews,
  getReviewsForSeller,
} from "./review.service.js";
import {
  reviewCreateSchema,
  reviewListQuerySchema,
} from "./review.validation.js";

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

export const postReview = async (req: Request, res: Response) => {
  const review = await createReview(authUser(req).id, req.body);
  sendResponse(res, 201, "Review submitted", review);
};

export const getMyReviewsController = async (req: Request, res: Response) => {
  const { page, limit } = parse(
    reviewListQuerySchema,
    req.query,
    "Invalid query",
  );
  const { items, total } = await getMyReviews(
    authUser(req).id,
    page,
    limit,
  );
  sendResponse(res, 200, "Your reviews fetched", items, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
};
