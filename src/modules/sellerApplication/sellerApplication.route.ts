import { Router } from "express";

import { requireRole } from "../../middlewares/requireRole.js";
import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getApplications,
  getMyApplication,
  patchApplication,
  postApplication,
} from "./sellerApplication.controller.js";
import {
  applicationCreateSchema,
  applicationDecisionSchema,
} from "./sellerApplication.validation.js";

export const sellerApplicationRouter = Router();

// Logged in: apply to become a seller.
sellerApplicationRouter.post(
  "/",
  verifyToken,
  validateBody(applicationCreateSchema),
  catchAsync(postApplication),
);

// Logged in: own latest application. Declared before /:id.
sellerApplicationRouter.get("/me", verifyToken, catchAsync(getMyApplication));

// Admin: every application, optional ?status= filter.
sellerApplicationRouter.get(
  "/",
  verifyToken,
  requireRole("admin"),
  catchAsync(getApplications),
);

// Admin: approve or reject ({ status: approved | rejected }).
sellerApplicationRouter.patch(
  "/:id",
  verifyToken,
  requireRole("admin"),
  validateBody(applicationDecisionSchema),
  catchAsync(patchApplication),
);
