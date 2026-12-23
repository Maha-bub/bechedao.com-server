import type { Request, Response } from "express";

import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { createApplication, getOwnApplication } from "./sellerApplication.service.js";

export const postApplication = async (req: Request, res: Response) => {
  const application = await createApplication(authUser(req).id, req.body);
  sendResponse(res, 201, "Application submitted", application);
};

export const getMyApplication = async (req: Request, res: Response) => {
  const application = await getOwnApplication(authUser(req).id);
  sendResponse(
    res,
    200,
    application ? "Application fetched" : "No application yet",
    application,
  );
};
