import { Router } from "express";

import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getFeatured, getMyReviewsController, getSellerReviews, postReview } from "./review.controller.js";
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

// Public: the strongest recent reviews for the home page. Fixed path,
// declared before /:id.
reviewRouter.get("/featured", catchAsync(getFeatured));

// Public: reviews about one seller. Fixed path, before /:id.
reviewRouter.get("/seller/:sellerId", catchAsync(getSellerReviews));
