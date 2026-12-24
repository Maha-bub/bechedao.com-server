import type { Request, Response } from "express";
import type Stripe from "stripe";

import { env } from "../../config/env.js";
import { parse } from "../../middlewares/validate.js";
import { authUser } from "../../middlewares/verifyToken.js";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { stripe } from "../../utils/stripe.js";
import {
  checkout,
  confirmPayment,
  createPremiumCheckout,
  getAllPayments,
  getMyPayments,
  getMySalePayments,
  markCheckoutFailed,
} from "./payment.service.js";
import { adminPaymentListQuerySchema, paymentListQuerySchema } from "./payment.validation.js";

// Returns the Stripe-hosted URL; the client redirects the buyer there.
export const postCheckout = async (req: Request, res: Response) => {
  const result = await checkout(authUser(req).id, req.body);
  sendResponse(res, 201, "Checkout session created", result);
};

export const postPremiumCheckout = async (req: Request, res: Response) => {
  const result = await createPremiumCheckout(authUser(req).id);
  sendResponse(res, 201, "Premium checkout session created", result);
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

export const getMySalesPaymentsController = async (
  req: Request,
  res: Response,
) => {
  const { page, limit } = parse(
    paymentListQuerySchema,
    req.query,
    "Invalid query",
  );
  const { items, total } = await getMySalePayments(
    authUser(req).id,
    page,
    limit,
  );
  sendResponse(res, 200, "Payments on your sales fetched", items, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
};

export const getPayments = async (req: Request, res: Response) => {
  const query = parse(adminPaymentListQuerySchema, req.query, "Invalid query");
  const { items, total } = await getAllPayments(query);
  sendResponse(res, 200, "Payments fetched", items, {
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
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
      if (result.type === "seller_premium") {
        res.redirect(`${env.clientUrl}/dashboard/seller?premium=success`);
        return;
      }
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

// Stripe calls this with the raw body (registered before express.json
// in app.ts). Signature is verified with STRIPE_WEBHOOK_SECRET, then
// the same confirmPayment() as the success route runs — both paths
// share one implementation (section 2.5 step 3).
export const postWebhook = async (req: Request, res: Response) => {
  const signature = req.headers["stripe-signature"];
  if (typeof signature !== "string") {
    throw new AppError(400, "Missing stripe-signature header");
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      signature,
      env.stripeWebhookSecret,
    );
  } catch {
    throw new AppError(400, "Invalid webhook signature");
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    await confirmPayment(session.id);
  }
  if (
    event.type === "checkout.session.expired" ||
    event.type === "checkout.session.async_payment_failed"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    await markCheckoutFailed(session.id);
  }

  // Always acknowledge so Stripe does not retry unrelated events.
  sendResponse(res, 200, "Webhook received", { received: true });
};
