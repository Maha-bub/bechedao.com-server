import { Router } from "express";

import { catchAsync } from "../../utils/catchAsync.js";
import { getFeatured, getSellerReviews } from "./review.controller.js";

export const reviewRouter = Router();

// Public: the strongest recent reviews for the home page. Fixed path,
// declared before /:id.
reviewRouter.get("/featured", catchAsync(getFeatured));

// Public: reviews about one seller. Fixed path, before /:id.
reviewRouter.get("/seller/:sellerId", catchAsync(getSellerReviews));
