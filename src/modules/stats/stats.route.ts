import { Router } from "express";

import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getUserStatsController } from "./stats.controller.js";

export const statsRouter = Router();

// Logged in: my own buyer stats (section 2.7). Fixed path, declared
// before any /:id route (none here yet).
statsRouter.get("/user", verifyToken, catchAsync(getUserStatsController));
