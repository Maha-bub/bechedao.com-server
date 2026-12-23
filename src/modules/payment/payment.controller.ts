import type { Request, Response } from "express";

import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { checkout } from "./payment.service.js";

// Returns the Stripe-hosted URL; the client redirects the buyer there.
export const postCheckout = async (req: Request, res: Response) => {
  const result = await checkout(authUser(req).id, req.body);
  sendResponse(res, 201, "Checkout session created", result);
};
