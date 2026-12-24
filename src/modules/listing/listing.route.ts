import { Router } from "express";

import {
  requirePremiumSeller,
  requireApprovedSeller,
  requireRole,
} from "../../middlewares/requireRole.js";
import { optionalToken, verifyToken } from "../../middlewares/verifyToken.js";
import { validateBody } from "../../middlewares/validate.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getAdminListings,
  getFeatured,
  getListing,
  getListings,
  getMyListings,
  patchListing,
  patchListingFeature,
  patchListingStatus,
  postListing,
  removeListing,
} from "./listing.controller.js";
import {
  featureSchema,
  listingCreateSchema,
  listingStatusSchema,
  listingUpdateSchema,
} from "./listing.validation.js";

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

// Approved seller: create a listing (starts as pending).
listingRouter.post(
  "/",
  verifyToken,
  requirePremiumSeller,
  validateBody(listingCreateSchema),
  catchAsync(postListing),
);

// Admin: full management list, optional ?status= filter. Fixed path,
// declared before /:id.
listingRouter.get(
  "/admin",
  verifyToken,
  requireRole("admin"),
  catchAsync(getAdminListings),
);

// Admin: approve / reject / mark sold — notifies the seller on
// approve and reject.
listingRouter.patch(
  "/:id/status",
  verifyToken,
  requireRole("admin"),
  validateBody(listingStatusSchema),
  catchAsync(patchListingStatus),
);

// Admin: feature or unfeature for the home carousel.
listingRouter.patch(
  "/:id/feature",
  verifyToken,
  requireRole("admin"),
  validateBody(featureSchema),
  catchAsync(patchListingFeature),
);

// Public: one listing (owner and admin can also open their own
// non-public ones). Declared after the fixed paths, before /:id edits.
listingRouter.get("/:id", optionalToken, catchAsync(getListing));

// Approved seller: edit own listing (blocked once an order is confirmed;
// the edit resets the listing to pending).
listingRouter.patch(
  "/:id",
  verifyToken,
  requirePremiumSeller,
  validateBody(listingUpdateSchema),
  catchAsync(patchListing),
);

// Owner or admin. The service decides hard vs soft delete from the
// attached orders, so this route only needs a logged-in user.
listingRouter.delete("/:id", verifyToken, catchAsync(removeListing));
