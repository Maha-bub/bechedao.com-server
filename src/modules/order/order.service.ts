import { ObjectId } from "mongodb";

import { getDb } from "../../config/db.js";
import type { AuthUser } from "../../middlewares/verifyToken.js";
import { AppError } from "../../utils/AppError.js";
import { notify } from "../../utils/notify.js";
import { stripe } from "../../utils/stripe.js";

// Fields every order keeps as a snapshot, so later listing edits or
// deletes never change what an order says (section 2.4).
type OrderSnapshot = {
  title: string;
  image: string;
  price: number;
};

const snapshotOf = (listing: Record<string, unknown>): OrderSnapshot => ({
  title: String(listing.title ?? ""),
  image: Array.isArray(listing.images) ? String(listing.images[0] ?? "") : "",
  price: Number(listing.price ?? 0),
});

// A user places an order: the listing must be approved and not deleted,
// and nobody can buy their own listing. The order starts as pending —
// payment confirmation moves it to confirmed (section 2.4).
export const createOrder = async (
  buyerId: string,
  input: { listingId: string; shippingAddress: string },
) => {
  const db = await getDb();

  if (!ObjectId.isValid(input.listingId)) {
    throw new AppError(400, "Invalid listing id");
  }
  const listing = await db
    .collection("listings")
    .findOne({ _id: new ObjectId(input.listingId) });
  if (!listing || listing.isDeleted || listing.status !== "approved") {
    throw new AppError(404, "Listing not available for purchase");
  }
  if (listing.sellerId === buyerId) {
    throw new AppError(403, "You cannot buy your own listing");
  }

  const now = new Date();
  const order = {
    listingId: input.listingId,
    ...snapshotOf(listing),
    buyerId,
    sellerId: listing.sellerId,
    shippingAddress: input.shippingAddress,
    status: "pending",
    paymentStatus: "unpaid",
    createdAt: now,
    updatedAt: now,
  };
  const result = await db.collection("orders").insertOne(order);

  await notify(
    db,
    listing.sellerId,
    "New order placed",
    `Someone ordered "${listing.title}".`,
    "order",
  );

  return { _id: result.insertedId, ...order };
};

// Paginated list of orders matching a filter, newest first.
const listOrders = async (
  filter: Record<string, unknown>,
  page: number,
  limit: number,
) => {
  const db = await getDb();
  const [items, total] = await Promise.all([
    db
      .collection("orders")
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    db.collection("orders").countDocuments(filter),
  ]);
  return { items, total };
};

// The signed-in buyer's own orders.
export const getMyOrders = (buyerId: string, page: number, limit: number) =>
  listOrders({ buyerId }, page, limit);

// Approved seller: orders placed on their listings.
export const getMySales = (sellerId: string, page: number, limit: number) =>
  listOrders({ sellerId }, page, limit);

// Admin: every order.
export const getAllOrders = async (query: {
  search?: string;
  status?: string;
  paymentStatus?: string;
  page: number;
  limit: number;
}) => {
  const db = await getDb();
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = { $regex: escaped, $options: "i" };
    const matchingUsers = await db
      .collection("users")
      .find({ $or: [{ name: pattern }, { email: pattern }] }, { projection: { _id: 1 } })
      .toArray();
    const userIds = matchingUsers.map((user) => user._id.toString());
    filter.$or = [
      { title: pattern },
      { listingId: query.search },
      { buyerId: { $in: userIds } },
      { sellerId: { $in: userIds } },
    ];
  }
  const [items, total] = await Promise.all([
    db.collection("orders").find(filter).sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit).limit(query.limit).toArray(),
    db.collection("orders").countDocuments(filter),
  ]);
  const userIds = [...new Set(items.flatMap((order) => [order.buyerId, order.sellerId]).filter((id) => typeof id === "string"))];
  const validIds = userIds.filter((id): id is string => ObjectId.isValid(id));
  const users = await db.collection("users").find(
    { _id: { $in: validIds.map((id) => new ObjectId(id)) } },
    { projection: { name: 1, email: 1, role: 1 } },
  ).toArray();
  const usersById = new Map(users.map((user) => [user._id.toString(), user]));
  return {
    items: items.map((order) => ({
      ...order,
      buyer: usersById.get(order.buyerId) ?? null,
      seller: usersById.get(order.sellerId) ?? null,
    })),
    total,
  };
};

// One order — the buyer, the seller or an admin may open it.
export const getOrderById = async (id: ObjectId, user: AuthUser) => {
  const db = await getDb();
  const order = await db.collection("orders").findOne({ _id: id });
  if (!order) {
    throw new AppError(404, "Order not found");
  }
  const involved =
    order.buyerId === user.id ||
    order.sellerId === user.id ||
    user.role === "admin";
  if (!involved) {
    throw new AppError(403, "This is not your order");
  }
  if (user.role === "admin") {
    const userIds = [order.buyerId, order.sellerId].filter(
      (value): value is string => typeof value === "string" && ObjectId.isValid(value),
    );
    const users = await db.collection("users").find(
      { _id: { $in: userIds.map((value) => new ObjectId(value)) } },
      { projection: { name: 1, email: 1, role: 1 } },
    ).toArray();
    const usersById = new Map(users.map((entry) => [entry._id.toString(), entry]));
    return {
      ...order,
      buyer: usersById.get(order.buyerId) ?? null,
      seller: usersById.get(order.sellerId) ?? null,
    };
  }
  return order;
};

// Shared guard for the status changes below: the order must exist and
// the caller must be its buyer or seller.
const ownOrder = async (id: ObjectId, user: AuthUser) => {
  const db = await getDb();
  const order = await db.collection("orders").findOne({ _id: id });
  if (!order) {
    throw new AppError(404, "Order not found");
  }
  if (order.buyerId !== user.id && order.sellerId !== user.id) {
    throw new AppError(403, "This is not your order");
  }
  return { db, order };
};

// Buyer or seller cancels — but only before shipping (section 2.4).
export const cancelOrder = async (id: ObjectId, user: AuthUser) => {
  const { db, order } = await ownOrder(id, user);
  if (!["pending", "confirmed"].includes(order.status)) {
    throw new AppError(409, `An ${order.status} order cannot be cancelled`);
  }

  await db
    .collection("orders")
    .updateOne(
      { _id: id },
      { $set: { status: "cancelled", updatedAt: new Date() } },
    );
  return db.collection("orders").findOne({ _id: id });
};

// The seller ships a confirmed order. Only the seller of this order
// (the route also requires an approved seller) may do it.
export const shipOrder = async (id: ObjectId, user: AuthUser) => {
  const { db, order } = await ownOrder(id, user);
  if (order.sellerId !== user.id) {
    throw new AppError(403, "Only the seller can ship this order");
  }
  if (order.status !== "confirmed") {
    throw new AppError(
      409,
      `Only a confirmed order can be shipped, this one is ${order.status}`,
    );
  }

  await db
    .collection("orders")
    .updateOne(
      { _id: id },
      { $set: { status: "shipped", updatedAt: new Date() } },
    );
  return db.collection("orders").findOne({ _id: id });
};

// Buyer or seller marks a shipped order as delivered (section 2.4).
export const deliverOrder = async (id: ObjectId, user: AuthUser) => {
  const { db, order } = await ownOrder(id, user);
  if (order.status !== "shipped") {
    throw new AppError(
      409,
      `Only a shipped order can be delivered, this one is ${order.status}`,
    );
  }

  await db
    .collection("orders")
    .updateOne(
      { _id: id },
      { $set: { status: "delivered", updatedAt: new Date() } },
    );
  return db.collection("orders").findOne({ _id: id });
};

// Admin refunds a paid order through Stripe, then marks both the
// payment and the order refunded (section 2.4).
export const refundOrder = async (id: ObjectId) => {
  const db = await getDb();
  const order = await db.collection("orders").findOne({ _id: id });
  if (!order) {
    throw new AppError(404, "Order not found");
  }
  if (order.status === "refunded") {
    throw new AppError(409, "This order is already refunded");
  }
  if (!["confirmed", "shipped", "delivered"].includes(order.status)) {
    throw new AppError(
      409,
      `Only a paid order can be refunded, this one is ${order.status}`,
    );
  }

  const payment = await db
    .collection("payments")
    .findOne({ orderId: id.toString(), status: "paid" });
  if (!payment) {
    throw new AppError(409, "No paid payment found for this order");
  }
  if (!payment.paymentIntentId) {
    throw new AppError(409, "This payment has no Stripe reference");
  }

  try {
    await stripe.refunds.create({ payment_intent: payment.paymentIntentId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    throw new AppError(502, `Stripe refund failed: ${message}`);
  }

  const now = new Date();
  await db
    .collection("payments")
    .updateOne(
      { _id: payment._id },
      { $set: { status: "refunded", updatedAt: now } },
    );
  await db
    .collection("orders")
    .updateOne(
      { _id: id },
      { $set: { status: "refunded", paymentStatus: "refunded", updatedAt: now } },
    );
  return db.collection("orders").findOne({ _id: id });
};
