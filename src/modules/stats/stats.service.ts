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

// Section 2.7: seller analytics — listings by status, orders received,
// revenue, pending shipments, monthly revenue, recent orders.
export const getSellerStats = async (sellerId: string) => {
  const db = await getDb();

  // Listings grouped by status (deleted ones never count).
  const statusRows = await db
    .collection("listings")
    .aggregate([
      { $match: { sellerId, isDeleted: { $ne: true } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ])
    .toArray();

  // Fixed shape so the dashboard can render all four tiles, even the
  // statuses with zero listings.
  const listingsByStatus: Record<string, number> = {
    pending: 0,
    approved: 0,
    sold: 0,
    rejected: 0,
  };
  for (const row of statusRows) {
    listingsByStatus[String(row._id)] = Number(row.count ?? 0);
  }

  // Orders received and revenue in one pass: only "paid" money is
  // revenue — cancelled and refunded orders add nothing.
  const [orderTotals] = await db
    .collection("orders")
    .aggregate([
      { $match: { sellerId } },
      {
        $group: {
          _id: null,
          ordersReceived: { $sum: 1 },
          revenue: {
            $sum: {
              $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$price", 0],
            },
          },
        },
      },
    ])
    .toArray();

  // Paid, confirmed, not yet shipped — waiting on the seller.
  const [pending] = await db
    .collection("orders")
    .aggregate([
      { $match: { sellerId, status: "confirmed" } },
      { $group: { _id: null, count: { $sum: 1 } } },
    ])
    .toArray();

  // Revenue per month, newest six months first.
  const monthlyRows = await db
    .collection("orders")
    .aggregate([
      { $match: { sellerId, paymentStatus: "paid" } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          revenue: { $sum: "$price" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 6 },
    ])
    .toArray();
  const monthlyRevenue = monthlyRows.map((row) => ({
    month: String(row._id),
    revenue: Number(row.revenue ?? 0),
    orders: Number(row.orders ?? 0),
  }));

  const recentOrders = await db
    .collection("orders")
    .aggregate([
      { $match: { sellerId } },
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
    .toArray();

  return {
    listingsByStatus,
    ordersReceived: Number(orderTotals?.ordersReceived ?? 0),
    revenue: Number(orderTotals?.revenue ?? 0),
    pendingShipments: Number(pending?.count ?? 0),
    monthlyRevenue,
    recentOrders,
  };
};
