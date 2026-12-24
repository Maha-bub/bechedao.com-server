import { Router } from "express";

import { requireApprovedSeller, requireRole } from "../../middlewares/requireRole.js";
import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getCancel,
  getMyPaymentsController,
  getMySalesPaymentsController,
  getPayments,
  getSuccess,
  postCheckout,
  postPremiumCheckout,
} from "./payment.controller.js";
import { checkoutSchema } from "./payment.validation.js";

export const paymentRouter = Router();

// Logged in: pay for an approved listing through Stripe Checkout.
paymentRouter.post(
  "/checkout",
  verifyToken,
  validateBody(checkoutSchema),
  catchAsync(postCheckout),
);

// Approved seller: pay the server-configured one-time premium price.
paymentRouter.post(
  "/premium/checkout",
  verifyToken,
  requireApprovedSeller,
  catchAsync(postPremiumCheckout),
);

// Logged in: payments for the orders I placed. Fixed path, before /:id.
paymentRouter.get("/my", verifyToken, catchAsync(getMyPaymentsController));

// Stripe return point (section 2.5): confirm, then redirect to the
// client success or cancel page. No auth — Stripe's session id is it.
paymentRouter.get("/success", catchAsync(getSuccess));
paymentRouter.get("/cancel", catchAsync(getCancel));

// Approved seller: payments for the orders on their listings.
// Fixed path, before /:id.
paymentRouter.get(
  "/sales",
  verifyToken,
  requireApprovedSeller,
  catchAsync(getMySalesPaymentsController),
);

// Admin: every payment.
paymentRouter.get("/", verifyToken, requireRole("admin"), catchAsync(getPayments));
