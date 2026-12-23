import { Router } from "express";

import { requireApprovedSeller, requireRole } from "../../middlewares/requireRole.js";
import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getOrder,
  getMyOrdersController,
  getMySalesController,
  getOrders,
  patchCancel,
  patchDelivered,
  patchRefund,
  patchShipped,
  postOrder,
} from "./order.controller.js";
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

// Approved seller: orders on my listings. Fixed path, before /:id.
orderRouter.get(
  "/sales",
  verifyToken,
  requireApprovedSeller,
  catchAsync(getMySalesController),
);

// Admin: every order.
orderRouter.get("/", verifyToken, requireRole("admin"), catchAsync(getOrders));

// Buyer, seller or admin: one order they are involved in.
orderRouter.get("/:id", verifyToken, catchAsync(getOrder));

// Buyer or seller: cancel while still before shipping.
orderRouter.patch("/:id/cancel", verifyToken, catchAsync(patchCancel));

// Approved seller: ship a confirmed order.
orderRouter.patch(
  "/:id/shipped",
  verifyToken,
  requireApprovedSeller,
  catchAsync(patchShipped),
);

// Buyer or seller: mark a shipped order delivered.
orderRouter.patch(
  "/:id/delivered",
  verifyToken,
  catchAsync(patchDelivered),
);

// Admin: refund a paid order through Stripe, then update order and
// payment to refunded.
orderRouter.patch(
  "/:id/refund",
  verifyToken,
  requireRole("admin"),
  catchAsync(patchRefund),
);
