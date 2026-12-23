import { ObjectId, type Document } from "mongodb";

import { getDb } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";
// Paginated reviews matching a filter, newest first.
const listReviews = async (
  filter: Document,
  page: number,
  limit: number,
) => {
  const db = await getDb();
  const [items, total] = await Promise.all([
    db
      .collection("reviews")
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    db.collection("reviews").countDocuments(filter),
  ]);
  return { items, total };
};

// Public home-page block: the strongest recent reviews.
export const getFeaturedReviews = async () => {
  const db = await getDb();
  return db
    .collection("reviews")
    .find({ rating: { $gte: 4 } })
    .sort({ createdAt: -1 })
    .limit(8)
    .toArray();
};

// Public: every review written about this seller's listings.
export const getReviewsForSeller = (
  sellerId: string,
  page: number,
  limit: number,
) => listReviews({ sellerId }, page, limit);

// The signed-in user's own reviews.
export const getMyReviews = (userId: string, page: number, limit: number) =>
  listReviews({ userId }, page, limit);

// Admin: every review.
export const getAllReviews = (page: number, limit: number) =>
  listReviews({}, page, limit);

// Admin removes a review.
export const deleteReview = async (id: ObjectId) => {
  const db = await getDb();
  const result = await db.collection("reviews").deleteOne({ _id: id });
  if (result.deletedCount === 0) {
    throw new AppError(404, "Review not found");
  }
  return { _id: id };
};

// Section 2.4: only the buyer, only when the order is delivered, only
// once per order, rating 1 to 5. The order supplies listing and
// seller — they never come from the body.
export const createReview = async (
  userId: string,
  input: { orderId: string; rating: number; comment: string },
) => {
  const db = await getDb();

  if (!ObjectId.isValid(input.orderId)) {
    throw new AppError(400, "Invalid order id");
  }
  const order = await db
    .collection("orders")
    .findOne({ _id: new ObjectId(input.orderId) });
  if (!order) {
    throw new AppError(404, "Order not found");
  }
  if (order.buyerId !== userId) {
    throw new AppError(403, "Only the buyer can review this order");
  }
  if (order.status !== "delivered") {
    throw new AppError(409, "Reviews are only possible after delivery");
  }

  const existing = await db
    .collection("reviews")
    .findOne({ orderId: input.orderId });
  if (existing) {
    throw new AppError(409, "You already reviewed this order");
  }

  const now = new Date();
  const review = {
    orderId: input.orderId,
    listingId: order.listingId,
    sellerId: order.sellerId,
    userId,
    rating: input.rating,
    comment: input.comment,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const result = await db.collection("reviews").insertOne(review);
    return { _id: result.insertedId, ...review };
  } catch (error) {
    // The unique orderId index is the second line of defence against
    // two reviews for one order racing each other.
    if ((error as { code?: number }).code === 11000) {
      throw new AppError(409, "You already reviewed this order");
    }
    throw error;
  }
};
