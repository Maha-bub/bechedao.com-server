import type { Request, Response } from "express";

import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { getOwnProfile } from "./user.service.js";

export const getMe = async (req: Request, res: Response) => {
  const user = await getOwnProfile(authUser(req)._id);
  sendResponse(res, 200, "Profile fetched", user);
};
