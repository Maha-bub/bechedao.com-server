import type { Request, Response } from "express";

import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { getUserStats } from "./stats.service.js";

// My own buyer stats — always scoped to the signed-in user, never to
// an id from the query (section 2.1).
export const getUserStatsController = async (req: Request, res: Response) => {
  const stats = await getUserStats(authUser(req).id);
  sendResponse(res, 200, "User stats fetched", stats);
};
