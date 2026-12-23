import type { Request, Response } from "express";

import { env } from "../../config/env.js";
import { parse } from "../../middlewares/validate.js";
import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  checkout,
  confirmPayment,
  getMyPayments,
} from "./payment.service.js";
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

// Stripe redirects the buyer here after a successful payment. We run
// the shared confirmation, then send the browser to the client page.
// No auth: the session id from Stripe is the proof.
export const getSuccess = async (req: Request, res: Response) => {
  const sessionId = String(req.query.session_id ?? "");
  if (!sessionId) {
    res.redirect(`${env.clientUrl}/payments/cancel?reason=missing-session`);
    return;
  }

  try {
    const result = await confirmPayment(sessionId);
    if (result.confirmed) {
      res.redirect(
        `${env.clientUrl}/payments/success?session_id=${encodeURIComponent(sessionId)}`,
      );
    } else {
      res.redirect(
        `${env.clientUrl}/payments/cancel?reason=${encodeURIComponent(result.reason)}`,
      );
    }
  } catch {
    res.redirect(`${env.clientUrl}/payments/cancel?reason=confirmation-failed`);
  }
};

// Stripe redirects the buyer here after cancelling checkout.
export const getCancel = async (_req: Request, res: Response) => {
  res.redirect(`${env.clientUrl}/payments/cancel`);
};
