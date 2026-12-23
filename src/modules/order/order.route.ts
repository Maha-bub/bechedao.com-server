import { Router } from "express";

import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getMyOrdersController, postOrder } from "./order.controller.js";
import { orderCreateSchema } from "./order.validation.js";

export const orderRouter = Router();

// Logged in: place an order for someone else's approved listing.
orderRouter.post(
  "/",
  verifyToken,
  validateBody(orderCreateSchema),
  catchAsync(postOrder),
);

// Logged in: orders I placed. Fixed path, declared before /:id.
orderRouter.get("/my", verifyToken, catchAsync(getMyOrdersController));
