import { Router } from "express";

import { requireApprovedSeller } from "../../middlewares/requireRole.js";
import { optionalToken, verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getFeatured,
  getListing,
  getListings,
  getMyListings,
} from "./listing.controller.js";

export const listingRouter = Router();

// Public browse with search, filters and pagination. optionalToken lets
// sellers and admins see their own non-public listings in the results.
listingRouter.get("/", optionalToken, catchAsync(getListings));

// Public: the featured set for the home page.
listingRouter.get("/featured", optionalToken, catchAsync(getFeatured));

// Approved seller: own listings for the dashboard. Fixed path, so it is
// declared before /:id.
listingRouter.get(
  "/mine",
  verifyToken,
  requireApprovedSeller,
  catchAsync(getMyListings),
);

// Public: one listing (owner and admin can also open their own
// non-public ones). Declared after the fixed paths, before /:id edits.
listingRouter.get("/:id", optionalToken, catchAsync(getListing));
