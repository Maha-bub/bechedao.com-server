import { Router } from "express";

import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getNotifications, patchRead } from "./notification.controller.js";

export const notificationRouter = Router();

// Logged in: my notifications, newest first.
notificationRouter.get("/", verifyToken, catchAsync(getNotifications));

// Logged in: mark one of my notifications as read.
notificationRouter.patch("/:id/read", verifyToken, catchAsync(patchRead));
