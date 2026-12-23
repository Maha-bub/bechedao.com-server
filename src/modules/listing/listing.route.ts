import { Router } from "express";

import { optionalToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getFeatured, getListing, getListings } from "./listing.controller.js";

export const listingRouter = Router();

// Public browse with search, filters and pagination. optionalToken lets
// sellers and admins see their own non-public listings in the results.
listingRouter.get("/", optionalToken, catchAsync(getListings));

// Public: the featured set for the home page.
listingRouter.get("/featured", optionalToken, catchAsync(getFeatured));

// Public: one listing (owner and admin can also open their own
// non-public ones). Declared after the fixed paths, before /:id edits.
listingRouter.get("/:id", optionalToken, catchAsync(getListing));
