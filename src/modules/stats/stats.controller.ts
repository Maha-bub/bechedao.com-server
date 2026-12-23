import type { Request, Response } from "express";

import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { getSellerStats, getAdminStats, getUserStats } from "./stats.service.js";

// My own buyer stats — always scoped to the signed-in user, never to
// an id from the query (section 2.1).
export const getUserStatsController = async (req: Request, res: Response) => {
  const stats = await getUserStats(authUser(req).id);
  sendResponse(res, 200, "User stats fetched", stats);
};

// Approved seller: stats for my own listings and sales.
export const getSellerStatsController = async (req: Request, res: Response) => {
  const stats = await getSellerStats(authUser(req).id);
  sendResponse(res, 200, "Seller stats fetched", stats);
};

// Admin: platform-wide numbers (section 2.7).
export const getAdminStatsController = async (_req: Request, res: Response) => {
  const stats = await getAdminStats();
  sendResponse(res, 200, "Admin stats fetched", stats);
};
