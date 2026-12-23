import type { Request, Response } from "express";

import { parse, parseId } from "../../middlewares/validate.js";
import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { getMyNotifications, markRead } from "./notification.service.js";
import { notificationListQuerySchema } from "./notification.validation.js";

export const getNotifications = async (req: Request, res: Response) => {
  const { page, limit } = parse(
    notificationListQuerySchema,
    req.query,
    "Invalid query",
  );
  const { items, total } = await getMyNotifications(
    authUser(req).id,
    page,
    limit,
  );
  sendResponse(res, 200, "Notifications fetched", items, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
};

export const patchRead = async (req: Request, res: Response) => {
  const notification = await markRead(
    parseId(req.params.id),
    authUser(req).id,
  );
  sendResponse(res, 200, "Notification marked as read", notification);
};
