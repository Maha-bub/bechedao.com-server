import { Router } from "express";

import { requireApprovedSeller, requireRole } from "../../middlewares/requireRole.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getAdminStatsController,
  getSellerStatsController,
  getUserStatsController,
} from "./stats.controller.js";

export const statsRouter = Router();

// Logged in: my own buyer stats (section 2.7). Fixed path, declared
// before any /:id route (none here yet).
statsRouter.get("/user", verifyToken, catchAsync(getUserStatsController));

// Approved seller: my own listing and sales stats.
statsRouter.get(
  "/seller",
  verifyToken,
  requireApprovedSeller,
  catchAsync(getSellerStatsController),
);

// Admin: platform-wide stats.
statsRouter.get(
  "/admin",
  verifyToken,
  requireRole("admin"),
  catchAsync(getAdminStatsController),
);
