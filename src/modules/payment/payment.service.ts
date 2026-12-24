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

// One-time seller premium checkout. The price and seller identity come
// from server configuration and the authenticated database record.
export const createPremiumCheckout = async (sellerId: string) => {
  if (!Number.isFinite(env.sellerPremiumPriceBdt) || Math.round(env.sellerPremiumPriceBdt * 100) < 1) {
    throw new AppError(503, "Seller premium pricing is not configured");
  }
  if (!ObjectId.isValid(sellerId)) {
    throw new AppError(401, "Invalid seller account");
  }

  const db = await getDb();
  const seller = await db.collection("users").findOne({ _id: new ObjectId(sellerId) });
  if (!seller || seller.role !== "seller" || seller.sellerStatus !== "approved") {
    throw new AppError(403, "Only approved sellers can purchase premium");
  }
  if (seller.premiumStatus === "active") {
    throw new AppError(409, "Seller premium is already active");
  }

  const pending = await db.collection("payments").findOne(
    { type: "seller_premium", sellerId, status: "pending" },
    { sort: { createdAt: -1 } },
  );
  if (pending?.checkoutSessionId) {
    const existing = await stripe.checkout.sessions.retrieve(pending.checkoutSessionId);
    if (existing.status === "open" && existing.url) {
      return { sessionId: existing.id, url: existing.url, amount: pending.amount };
    }
    if (existing.status === "complete") {
      await confirmPayment(existing.id);
      const updatedSeller = await db.collection("users").findOne({ _id: seller._id });
      if (updatedSeller?.premiumStatus === "active") {
        throw new AppError(409, "Seller premium is already active");
      }
    }
    await db.collection("payments").updateOne(
      { _id: pending._id, status: "pending" },
      { $set: { status: "failed", updatedAt: new Date() } },
    );
  }

  const now = new Date();
  const payment = {
    type: "seller_premium",
    sellerId,
    transactionId: `txn_${randomUUID()}`,
    amount: env.sellerPremiumPriceBdt,
    currency: "bdt",
    status: "pending",
    checkoutSessionId: "",
    paymentIntentId: "",
    createdAt: now,
    updatedAt: now,
  };
  let inserted;
  try {
    inserted = await db.collection("payments").insertOne(payment);
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      const existing = await db.collection("payments").findOne(
        { sellerId, type: "seller_premium", status: "pending" },
        { sort: { createdAt: -1 } },
      );
      if (existing?.checkoutSessionId) {
        const session = await stripe.checkout.sessions.retrieve(existing.checkoutSessionId);
        if (session.status === "open" && session.url) {
          return { sessionId: session.id, url: session.url, amount: existing.amount };
        }
      }
      throw new AppError(409, "A seller premium checkout is already being created");
    }
    throw error;
  }
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{
        price_data: {
          currency: "bdt",
          product_data: { name: "Bechedaw Seller Premium" },
          unit_amount: Math.round(env.sellerPremiumPriceBdt * 100),
        },
        quantity: 1,
      }],
      success_url: `${env.serverUrl}/api/v1/payments/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.serverUrl}/api/v1/payments/cancel?session_id={CHECKOUT_SESSION_ID}`,
      metadata: {
        paymentType: "seller_premium",
        paymentId: inserted.insertedId.toString(),
        sellerId,
      },
    });
    await db.collection("payments").updateOne(
      { _id: inserted.insertedId },
      { $set: { checkoutSessionId: session.id, updatedAt: new Date() } },
    );
    return { sessionId: session.id, url: session.url, amount: payment.amount };
  } catch (error) {
    await db.collection("payments").deleteOne({ _id: inserted.insertedId });
    const message = error instanceof Error ? error.message : "unknown error";
    throw new AppError(502, `Stripe checkout failed: ${message}`);
  }
};

export const markCheckoutFailed = async (sessionId: string) => {
  if (!sessionId) return;
  const db = await getDb();
  const payment = await db.collection("payments").findOne({ checkoutSessionId: sessionId, status: "pending" });
  if (!payment) return;
  await db.collection("payments").updateOne(
    { _id: payment._id, status: "pending" },
    { $set: { status: "failed", updatedAt: new Date() } },
  );
  if (payment.type !== "seller_premium" && payment.orderId) {
    await db.collection("orders").updateOne(
      { _id: new ObjectId(payment.orderId), paymentStatus: "unpaid" },
      { $set: { paymentStatus: "failed", updatedAt: new Date() } },
    );
  }
};

// One refund shared by the lost-race branch below and available to
// the admin refund endpoint (which lives in the order module).
const refundIntent = async (paymentIntentId: string, idempotencyKey?: string) => {
  try {
    await stripe.refunds.create(
      { payment_intent: paymentIntentId },
      idempotencyKey ? { idempotencyKey } : undefined,
    );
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
    return {
      confirmed: true,
      reason: "Already handled",
      ...(payment.type === "seller_premium" && { type: "seller_premium" }),
    };
  }
  if (session.amount_total !== Math.round(payment.amount * 100)) {
    return { confirmed: false, reason: "Amount mismatch" };
  }
  if (session.currency?.toLowerCase() !== String(payment.currency ?? "bdt").toLowerCase()) {
    return { confirmed: false, reason: "Currency mismatch" };
  }

  const intent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : (session.payment_intent?.id ?? "");

  if (payment.type === "seller_premium") {
    if (
      session.metadata?.paymentType !== "seller_premium" ||
      session.metadata.paymentId !== payment._id.toString() ||
      session.metadata.sellerId !== payment.sellerId ||
      !ObjectId.isValid(payment.sellerId)
    ) {
      return { confirmed: false, reason: "Premium payment metadata mismatch" };
    }
    const activated = await db.collection("users").updateOne(
      { _id: new ObjectId(payment.sellerId), role: "seller", sellerStatus: "approved" },
      { $set: { premiumStatus: "active", premiumActivatedAt: new Date() } },
    );
    if (activated.matchedCount === 0) {
      const refundError = intent
        ? await refundIntent(intent, `seller-premium-refund-${payment._id.toString()}`)
        : "no intent";
      if (refundError) throw new AppError(502, `Premium refund failed: ${refundError}`);
      await db.collection("payments").updateOne(
        { _id: payment._id },
        { $set: { status: "refunded", updatedAt: new Date() } },
      );
      return { confirmed: false, reason: "Seller is no longer eligible for premium" };
    }
    const claim = await db.collection("payments").updateOne(
      { _id: payment._id, status: { $in: ["pending", "failed"] } },
      { $set: { status: "paid", paymentIntentId: intent, updatedAt: new Date() } },
    );
    if (claim.matchedCount === 0) {
      return { confirmed: true, reason: "Already handled", type: "seller_premium" };
    }
    await notify(
      db,
      payment.sellerId,
      "Seller premium activated",
      "Your verified premium payment is complete. You can now create listings.",
      "payment",
    );
    return { confirmed: true, reason: "Seller premium activated", type: "seller_premium" };
  }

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
