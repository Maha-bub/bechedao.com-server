import type { Request, Response } from "express";

import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { createApplication } from "./sellerApplication.service.js";

export const postApplication = async (req: Request, res: Response) => {
  const application = await createApplication(authUser(req).id, req.body);
  sendResponse(res, 201, "Application submitted", application);
};
