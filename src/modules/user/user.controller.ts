import type { Request, Response } from "express";

import { env } from "../../config/env.js";
import { authUser } from "../../middlewares/verifyToken.js";
import { parse, parseId } from "../../middlewares/validate.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  addToWishlist,
  getOwnProfile,
  getUserWithOrders,
  getWishlist,
  listUsers,
  promoteUser,
  removeFromWishlist,
  setBan,
  updateOwnProfile,
} from "./user.service.js";
import {
  banSchema,
  listUsersQuerySchema,
  promoteSchema,
} from "./user.validation.js";

export const getMe = async (req: Request, res: Response) => {
  const user = await getOwnProfile(authUser(req)._id);
  // The premium panel shows the price before checkout; it rides along
  // with the profile the seller dashboard already loads.
  sendResponse(res, 200, "Profile fetched", {
    ...user,
    premiumPriceBdt: env.sellerPremiumPriceBdt,
  });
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

export const getUsers = async (req: Request, res: Response) => {
  const query = parse(listUsersQuerySchema, req.query, "Invalid query");
  const { items, total } = await listUsers(query);
  sendResponse(res, 200, "Users fetched", items, {
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  });
};

export const getUser = async (req: Request, res: Response) => {
  const user = await getUserWithOrders(parseId(req.params.id));
  sendResponse(res, 200, "User fetched", user);
};

export const patchUserBan = async (req: Request, res: Response) => {
  const user = await setBan(
    parseId(req.params.id),
    req.body.banned,
    authUser(req)._id,
  );
  sendResponse(res, 200, req.body.banned ? "User banned" : "User unbanned", user);
};

export const patchUserPromote = async (req: Request, res: Response) => {
  const user = await promoteUser(
    parseId(req.params.id),
    req.body.role,
    authUser(req)._id,
  );
  sendResponse(res, 200, `User promoted to ${req.body.role}`, user);
};
