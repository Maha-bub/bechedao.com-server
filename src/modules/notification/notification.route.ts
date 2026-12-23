import { Router } from "express";

import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getNotifications } from "./notification.controller.js";

export const notificationRouter = Router();

// Logged in: my notifications, newest first.
notificationRouter.get("/", verifyToken, catchAsync(getNotifications));
