import { ObjectId } from "mongodb";

import { getDb } from "../../config/db.js";

// Section 2.7: user analytics. Aggregation only ($match, $group,
// $project, $sort) — the numbers are computed by MongoDB, not by
// loading whole collections into Node.
export const getUserStats = async (userId: string) => {
  const db = await getDb();

  // Orders grouped by payment status: count every order, but only
  // "paid" money counts as spent — cancelled and refunded don't.
  const byPayment = await db
    .collection("orders")
    .aggregate([
      { $match: { buyerId: userId } },
      {
        $group: {
          _id: "$paymentStatus",
          count: { $sum: 1 },
          total: { $sum: "$price" },
        },
      },
    ])
    .toArray();

  let totalOrders = 0;
  let totalSpent = 0;
  for (const row of byPayment) {
    totalOrders += Number(row.count ?? 0);
    if (row._id === "paid") totalSpent = Number(row.total ?? 0);
  }

  // Wishlist size — the ids live on the user document.
  const [wishlist] = await db
    .collection("users")
    .aggregate([
      { $match: { _id: new ObjectId(userId) } },
      { $project: { count: { $size: { $ifNull: ["$wishlist", []] } } } },
    ])
    .toArray();
  const wishlistCount = Number(wishlist?.count ?? 0);

  const [recentOrders, recentReviews] = await Promise.all([
    db
      .collection("orders")
      .aggregate([
        { $match: { buyerId: userId } },
        { $sort: { createdAt: -1 } },
        { $limit: 5 },
        {
          $project: {
            title: 1,
            price: 1,
            status: 1,
            paymentStatus: 1,
            createdAt: 1,
          },
        },
      ])
      .toArray(),
    db
      .collection("reviews")
      .aggregate([
        { $match: { userId } },
        { $sort: { createdAt: -1 } },
        { $limit: 5 },
        { $project: { rating: 1, comment: 1, listingId: 1, createdAt: 1 } },
      ])
      .toArray(),
  ]);

  return { totalOrders, totalSpent, wishlistCount, recentOrders, recentReviews };
};
