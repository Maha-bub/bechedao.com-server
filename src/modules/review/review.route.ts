import { Router } from "express";

import { requireRole } from "../../middlewares/requireRole.js";
import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getFeatured,
  getMyReviewsController,
  getReviews,
  getSellerReviews,
  postReview,
  removeReview,
} from "./review.controller.js";
import { reviewCreateSchema } from "./review.validation.js";

export const reviewRouter = Router();

// Logged in: review a delivered order I bought.
reviewRouter.post(
  "/",
  verifyToken,
  validateBody(reviewCreateSchema),
  catchAsync(postReview),
);

// Logged in: reviews I wrote. Fixed path, before /:id.
reviewRouter.get("/my", verifyToken, catchAsync(getMyReviewsController));

// Admin: every review.
reviewRouter.get("/", verifyToken, requireRole("admin"), catchAsync(getReviews));

// Admin: remove a review.
reviewRouter.delete(
  "/:id",
  verifyToken,
  requireRole("admin"),
  catchAsync(removeReview),
);

// Public: the strongest recent reviews for the home page. Fixed path,
// declared before /:id.
reviewRouter.get("/featured", catchAsync(getFeatured));

// Public: reviews about one seller. Fixed path, before /:id.
reviewRouter.get("/seller/:sellerId", catchAsync(getSellerReviews));
