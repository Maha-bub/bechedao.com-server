import type { Document, ObjectId } from "mongodb";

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
