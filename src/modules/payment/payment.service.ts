import { randomUUID } from "node:crypto";

import { ObjectId } from "mongodb";

import { getDb } from "../../config/db.js";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import { notify } from "../../utils/notify.js";
import { stripe } from "../../utils/stripe.js";
import { createOrder } from "../order/order.service.js";

// Section 2.5: checkout creates the pending order, a pending payment
// with a unique transactionId, and a Stripe Checkout Session whose
// amount is the database price x 100.
export const checkout = async (
  buyerId: string,
  input: { listingId: string; shippingAddress: string },
) => {
  const db = await getDb();

  // Reuses the order rules: approved listing, not your own, snapshot.
  const order = await createOrder(buyerId, input);

  const now = new Date();
  const payment = {
    orderId: order._id.toString(),
    transactionId: `txn_${randomUUID()}`,
    amount: order.price,
    currency: "bdt",
    status: "pending",
    checkoutSessionId: "",
    paymentIntentId: "",
    createdAt: now,
    updatedAt: now,
  };
  const inserted = await db.collection("payments").insertOne(payment);

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "bdt",
            product_data: { name: order.title },
            unit_amount: Math.round(order.price * 100),
          },
          quantity: 1,
        },
      ],
      success_url: `${env.serverUrl}/api/v1/payments/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.serverUrl}/api/v1/payments/cancel?session_id={CHECKOUT_SESSION_ID}`,
      metadata: {
        orderId: order._id.toString(),
        paymentId: inserted.insertedId.toString(),
      },
    });

    await db.collection("payments").updateOne(
      { _id: inserted.insertedId },
      { $set: { checkoutSessionId: session.id, updatedAt: new Date() } },
    );

    return {
      orderId: order._id,
      paymentId: inserted.insertedId,
      sessionId: session.id,
      url: session.url,
    };
  } catch (error) {
    // Stripe never opened: undo the order and payment so nothing is
    // left behind for the buyer to see.
    await db.collection("payments").deleteOne({ _id: inserted.insertedId });
    await db.collection("orders").deleteOne({ _id: order._id });
    const message = error instanceof Error ? error.message : "unknown error";
    throw new AppError(502, `Stripe checkout failed: ${message}`);
  }
};

// One refund shared by the lost-race branch below and available to
// the admin refund endpoint (which lives in the order module).
const refundIntent = async (paymentIntentId: string) => {
  try {
    await stripe.refunds.create({ payment_intent: paymentIntentId });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "unknown error";
  }
};

// Paginated payments matching a filter, newest first.
const listPayments = async (
  filter: Record<string, unknown>,
  page: number,
  limit: number,
) => {
  const db = await getDb();
  const [items, total] = await Promise.all([
    db
      .collection("payments")
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    db.collection("payments").countDocuments(filter),
  ]);
  return { items, total };
};

// Payments behind one side of the orders: the buyer's own payments.
export const getMyPayments = async (
  buyerId: string,
  page: number,
  limit: number,
) => {
  const db = await getDb();
  const myOrders = await db
    .collection("orders")
    .find({ buyerId }, { projection: { _id: 1 } })
    .toArray();
  const ids = myOrders.map((order) => order._id.toString());
  if (ids.length === 0) return { items: [], total: 0 };
  return listPayments({ orderId: { $in: ids } }, page, limit);
};

// Approved seller: payments for orders placed on their listings.
export const getMySalePayments = async (
  sellerId: string,
  page: number,
  limit: number,
) => {
  const db = await getDb();
  const myOrders = await db
    .collection("orders")
    .find({ sellerId }, { projection: { _id: 1 } })
    .toArray();
  const ids = myOrders.map((order) => order._id.toString());
  if (ids.length === 0) return { items: [], total: 0 };
  return listPayments({ orderId: { $in: ids } }, page, limit);
};

// Admin: every payment.
export const getAllPayments = (query: {
  search?: string;
  status?: string;
  minAmount?: number;
  maxAmount?: number;
  page: number;
  limit: number;
}) => {
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.transactionId = { $regex: escaped, $options: "i" };
  }
  if (query.minAmount !== undefined || query.maxAmount !== undefined) {
    filter.amount = {
      ...(query.minAmount !== undefined && { $gte: query.minAmount }),
      ...(query.maxAmount !== undefined && { $lte: query.maxAmount }),
    };
  }
  return listPayments(filter, query.page, query.limit);
};

// Section 2.5 steps 3-5, shared by GET /payments/success and the
// webhook: retrieve the session, check payment_status === "paid" and
// the amount, then move the payment pending -> paid exactly once. An
// already-paid payment is left alone (idempotent).
export const confirmPayment = async (sessionId: string) => {
  const db = await getDb();

  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== "paid") {
    return { confirmed: false, reason: "Session not paid yet" };
  }

  const payment = await db
    .collection("payments")
    .findOne({ checkoutSessionId: sessionId });
  if (!payment) {
    return { confirmed: false, reason: "Payment not found" };
  }
  if (payment.status === "paid" || payment.status === "refunded") {
    return { confirmed: true, reason: "Already handled" };
  }
  if (session.amount_total !== Math.round(payment.amount * 100)) {
    return { confirmed: false, reason: "Amount mismatch" };
  }

  const intent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : (session.payment_intent?.id ?? "");

  // Atomic claim: only one caller can flip pending -> paid.
  const claim = await db.collection("payments").updateOne(
    { _id: payment._id, status: "pending" },
    { $set: { status: "paid", paymentIntentId: intent, updatedAt: new Date() } },
  );
  if (claim.matchedCount === 0) {
    return { confirmed: true, reason: "Already handled" };
  }

  const order = await db
    .collection("orders")
    .findOne({ _id: new ObjectId(payment.orderId) });
  if (!order) {
    return { confirmed: false, reason: "Order not found" };
  }
  const now = new Date();

  // Step 4: the listing becomes sold only if it is still approved.
  const sold = await db.collection("listings").updateOne(
    { _id: new ObjectId(order.listingId), status: "approved" },
    { $set: { status: "sold", updatedAt: now } },
  );

  if (sold.matchedCount === 0) {
    // Another buyer already took the listing: give this buyer's money
    // back through Stripe and mark everything refunded.
    const refundError = intent ? await refundIntent(intent) : "no intent";
    if (refundError) {
      throw new AppError(502, `Refund failed: ${refundError}`);
    }
    await db
      .collection("payments")
      .updateOne(
        { _id: payment._id },
        { $set: { status: "refunded", updatedAt: now } },
      );
    await db
      .collection("orders")
      .updateOne(
        { _id: order._id },
        { $set: { status: "refunded", paymentStatus: "refunded", updatedAt: now } },
      );
    return { confirmed: true, reason: "Listing already sold, payment refunded" };
  }

  // Step 5: order becomes confirmed / paid.
  await db.collection("orders").updateOne(
    { _id: order._id },
    { $set: { status: "confirmed", paymentStatus: "paid", updatedAt: now } },
  );
  await notify(
    db,
    order.buyerId,
    "Payment successful",
    `Your payment for "${order.title}" was received. The seller will ship it soon.`,
    "payment",
  );

  return { confirmed: true, reason: "Payment confirmed" };
};
