import { Router } from "express";

import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { postOrder } from "./order.controller.js";
import { orderCreateSchema } from "./order.validation.js";

export const orderRouter = Router();

// Logged in: place an order for someone else's approved listing.
orderRouter.post(
  "/",
  verifyToken,
  validateBody(orderCreateSchema),
  catchAsync(postOrder),
);
