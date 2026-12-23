import { Router } from "express";

import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { postApplication } from "./sellerApplication.controller.js";
import { applicationCreateSchema } from "./sellerApplication.validation.js";

export const sellerApplicationRouter = Router();

// Logged in: apply to become a seller.
sellerApplicationRouter.post(
  "/",
  verifyToken,
  validateBody(applicationCreateSchema),
  catchAsync(postApplication),
);
