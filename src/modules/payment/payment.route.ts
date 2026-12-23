import { Router } from "express";

import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { postCheckout } from "./payment.controller.js";
import { checkoutSchema } from "./payment.validation.js";

export const paymentRouter = Router();

// Logged in: pay for an approved listing through Stripe Checkout.
paymentRouter.post(
  "/checkout",
  verifyToken,
  validateBody(checkoutSchema),
  catchAsync(postCheckout),
);
