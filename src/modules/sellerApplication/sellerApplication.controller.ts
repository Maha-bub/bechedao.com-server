import type { Request, Response } from "express";

import { authUser } from "../../middlewares/verifyToken.js";
import { parse, parseId } from "../../middlewares/validate.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createApplication,
  decideApplication,
  getOwnApplication,
  listApplications,
} from "./sellerApplication.service.js";
import { applicationListQuerySchema } from "./sellerApplication.validation.js";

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

export const getApplications = async (req: Request, res: Response) => {
  const { status, search, page, limit } = parse(
    applicationListQuerySchema,
    req.query,
    "Invalid query",
  );
  const { items, total } = await listApplications(status, search, page, limit);
  sendResponse(res, 200, "Applications fetched", items, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
};

export const patchApplication = async (req: Request, res: Response) => {
  const application = await decideApplication(
    parseId(req.params.id),
    req.body.status,
    req.body.reason,
  );
  sendResponse(
    res,
    200,
    `Application ${req.body.status}`,
    application,
  );
};
