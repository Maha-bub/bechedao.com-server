import type { Request, Response } from "express";

import { parse, parseId } from "../../middlewares/validate.js";
import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  adminListings,
  createListing,
  deleteListing,
  getFeaturedListings,
  getListingById,
  getOwnListings,
  searchListings,
  setFeatured,
  setListingStatus,
  updateListing,
} from "./listing.service.js";
import {
  adminListingsQuerySchema,
  featureSchema,
  listingCreateSchema,
  listingQuerySchema,
  listingStatusSchema,
  listingUpdateSchema,
  myListingsQuerySchema,
} from "./listing.validation.js";

export const getListings = async (req: Request, res: Response) => {
  const query = parse(listingQuerySchema, req.query, "Invalid query");
  const { items, total } = await searchListings(query, req.user);
  sendResponse(res, 200, "Listings fetched", items, {
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  });
};

export const getFeatured = async (req: Request, res: Response) => {
  const listings = await getFeaturedListings(req.user);
  sendResponse(res, 200, "Featured listings fetched", listings);
};

export const getListing = async (req: Request, res: Response) => {
  const listing = await getListingById(parseId(req.params.id), req.user);
  sendResponse(res, 200, "Listing fetched", listing);
};

export const getMyListings = async (req: Request, res: Response) => {
  const { page, limit } = parse(
    myListingsQuerySchema,
    req.query,
    "Invalid query",
  );
  const { items, total } = await getOwnListings(
    authUser(req).id,
    page,
    limit,
  );
  sendResponse(res, 200, "Your listings fetched", items, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
};

export const postListing = async (req: Request, res: Response) => {
  const listing = await createListing(authUser(req).id, req.body);
  sendResponse(res, 201, "Listing submitted for review", listing);
};

export const patchListing = async (req: Request, res: Response) => {
  const listing = await updateListing(
    parseId(req.params.id),
    authUser(req).id,
    req.body,
  );
  sendResponse(res, 200, "Listing updated, back in review", listing);
};

export const removeListing = async (req: Request, res: Response) => {
  const result = await deleteListing(parseId(req.params.id), authUser(req));
  sendResponse(
    res,
    200,
    result.softDeleted
      ? "Listing has orders — hidden instead of deleted"
      : "Listing deleted",
    result,
  );
};

export const getAdminListings = async (req: Request, res: Response) => {
  const query = parse(
    adminListingsQuerySchema,
    req.query,
    "Invalid query",
  );
  const { items, total } = await adminListings(query);
  sendResponse(res, 200, "Listings fetched", items, {
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  });
};

export const patchListingStatus = async (req: Request, res: Response) => {
  const listing = await setListingStatus(
    parseId(req.params.id),
    req.body.status,
    req.body.reason,
    authUser(req).id,
  );
  sendResponse(res, 200, `Listing marked ${req.body.status}`, listing);
};

export const patchListingFeature = async (req: Request, res: Response) => {
  const listing = await setFeatured(
    parseId(req.params.id),
    req.body.featured,
  );
  sendResponse(
    res,
    200,
    req.body.featured ? "Listing featured" : "Listing unfeatured",
    listing,
  );
};
