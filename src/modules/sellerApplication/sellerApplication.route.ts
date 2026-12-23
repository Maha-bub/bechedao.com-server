import { Router } from "express";

import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getMyApplication,
  postApplication,
} from "./sellerApplication.controller.js";
import { applicationCreateSchema } from "./sellerApplication.validation.js";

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
