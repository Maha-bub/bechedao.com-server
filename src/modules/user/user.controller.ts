import type { Request, Response } from "express";

import { authUser } from "../../middlewares/verifyToken.js";
import { parseId } from "../../middlewares/validate.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  addToWishlist,
  getOwnProfile,
  getWishlist,
  removeFromWishlist,
  updateOwnProfile,
} from "./user.service.js";

export const getMe = async (req: Request, res: Response) => {
  const user = await getOwnProfile(authUser(req)._id);
  sendResponse(res, 200, "Profile fetched", user);
};

export const patchMe = async (req: Request, res: Response) => {
  const user = await updateOwnProfile(authUser(req)._id, req.body);
  sendResponse(res, 200, "Profile updated", user);
};

export const getMyWishlist = async (req: Request, res: Response) => {
  const listings = await getWishlist(authUser(req)._id);
  sendResponse(res, 200, "Wishlist fetched", listings);
};

export const postMyWishlist = async (req: Request, res: Response) => {
  const listings = await addToWishlist(
    authUser(req)._id,
    parseId(req.body.listingId),
  );
  sendResponse(res, 200, "Added to wishlist", listings);
};

export const deleteMyWishlist = async (req: Request, res: Response) => {
  const listings = await removeFromWishlist(
    authUser(req)._id,
    parseId(req.body.listingId),
  );
  sendResponse(res, 200, "Removed from wishlist", listings);
};
