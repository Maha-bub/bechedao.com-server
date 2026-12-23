import type { Request, Response } from "express";

import { parse } from "../../middlewares/validate.js";
import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { checkout, getMyPayments } from "./payment.service.js";
import { paymentListQuerySchema } from "./payment.validation.js";

// Returns the Stripe-hosted URL; the client redirects the buyer there.
export const postCheckout = async (req: Request, res: Response) => {
  const result = await checkout(authUser(req).id, req.body);
  sendResponse(res, 201, "Checkout session created", result);
};

export const getMyPaymentsController = async (req: Request, res: Response) => {
  const { page, limit } = parse(
    paymentListQuerySchema,
    req.query,
    "Invalid query",
  );
  const { items, total } = await getMyPayments(
    authUser(req).id,
    page,
    limit,
  );
  sendResponse(res, 200, "Your payments fetched", items, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
};
