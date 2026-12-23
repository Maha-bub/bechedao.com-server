import type { Request, Response } from "express";

import { parse } from "../../middlewares/validate.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { getFeaturedListings, searchListings } from "./listing.service.js";
import { listingQuerySchema } from "./listing.validation.js";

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
