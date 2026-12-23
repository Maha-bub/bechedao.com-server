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

// Section 2.7: admin analytics — users, sellers, listings, orders,
// revenue, trends, popular categories and application approvals.
export const getAdminStats = async () => {
  const db = await getDb();

  // Total users and how far each seller application track has got.
  const [userTotals] = await db
    .collection("users")
    .aggregate([{ $group: { _id: null, total: { $sum: 1 } } }])
    .toArray();
  const sellerRows = await db
    .collection("users")
    .aggregate([
      { $match: { role: "seller" } },
      { $group: { _id: "$sellerStatus", count: { $sum: 1 } } },
    ])
    .toArray();
  const sellers: Record<string, number> = {
    pending: 0,
    approved: 0,
    rejected: 0,
  };
  for (const row of sellerRows) {
    const key = String(row._id ?? "");
    if (key in sellers) sellers[key] = Number(row.count ?? 0);
  }

  // Listings by status (soft-deleted ones never count).
  const listingRows = await db
    .collection("listings")
    .aggregate([
      { $match: { isDeleted: { $ne: true } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ])
    .toArray();
  const listingsByStatus: Record<string, number> = {
    pending: 0,
    approved: 0,
    sold: 0,
    rejected: 0,
  };
  for (const row of listingRows) {
    const key = String(row._id ?? "");
    if (key in listingsByStatus) listingsByStatus[key] = Number(row.count ?? 0);
  }

  // Order count comes from orders; revenue comes from verified paid payments.
  const [orderTotals] = await db
    .collection("orders")
    .aggregate([
      { $group: { _id: null, totalOrders: { $sum: 1 } } },
    ])
    .toArray();
  const [paymentTotals] = await db
    .collection("payments")
    .aggregate([
      { $match: { status: "paid" } },
      { $group: { _id: null, revenue: { $sum: "$amount" } } },
    ])
    .toArray();

  // Monthly trends, newest six months first then flipped to oldest
  // first so a chart reads left to right.
  const trend = async (
    collection: string,
    extraMatch: Record<string, unknown>,
    field: string,
  ) => {
    const rows = await db
      .collection(collection)
      .aggregate([
        { $match: extraMatch },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: `$${field}` } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: -1 } },
        { $limit: 6 },
      ])
      .toArray();
    return rows
      .map((row) => ({ month: String(row._id), count: Number(row.count ?? 0) }))
      .reverse();
  };

  const [monthlyOrders, monthlyListings, monthlyApprovals] = await Promise.all([
    trend("orders", {}, "createdAt"),
    trend("listings", {}, "createdAt"),
    trend("sellerApplications", { status: "approved" }, "createdAt"),
  ]);

  // Most ordered categories: paid orders joined to their listing
  // (orders store listingId as a string, so $toObjectId bridges the
  // types). $unwind is not in the allowed stage list, so the first
  // lookup element is taken inside $group instead.
  const popularCategories = await db
    .collection("orders")
    .aggregate([
      { $match: { paymentStatus: "paid" } },
      {
        $lookup: {
          from: "listings",
          let: { lid: "$listingId" },
          pipeline: [
            { $match: { $expr: { $eq: ["$_id", { $toObjectId: "$$lid" }] } } },
            { $project: { category: 1 } },
          ],
          as: "listing",
        },
      },
      {
        $group: {
          _id: { $arrayElemAt: ["$listing.category", 0] },
          orders: { $sum: 1 },
        },
      },
      { $sort: { orders: -1 } },
      { $limit: 5 },
    ])
    .toArray();

  const [pendingApplications] = await db
    .collection("sellerApplications")
    .aggregate([
      { $match: { status: "pending" } },
      { $group: { _id: null, count: { $sum: 1 } } },
    ])
    .toArray();

  const monthlyRevenueRows = await db
    .collection("payments")
    .aggregate([
      { $match: { status: "paid" } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$updatedAt" } },
          revenue: { $sum: "$amount" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 6 },
    ])
    .toArray();

  const [recentOrders, recentApplications] = await Promise.all([
    db
      .collection("orders")
      .aggregate([
        { $sort: { createdAt: -1 } },
        { $limit: 6 },
        {
          $lookup: {
            from: "users",
            let: { uid: { $toObjectId: "$buyerId" } },
            pipeline: [
              { $match: { $expr: { $eq: ["$_id", "$$uid"] } } },
              { $project: { name: 1, email: 1 } },
            ],
            as: "buyerRows",
          },
        },
        {
          $project: {
            title: 1,
            price: 1,
            status: 1,
            paymentStatus: 1,
            createdAt: 1,
            buyer: { $arrayElemAt: ["$buyerRows", 0] },
          },
        },
      ])
      .toArray(),
    db
      .collection("sellerApplications")
      .aggregate([
        { $sort: { createdAt: -1 } },
        { $limit: 6 },
        {
          $lookup: {
            from: "users",
            let: { uid: { $toObjectId: "$userId" } },
            pipeline: [
              { $match: { $expr: { $eq: ["$_id", "$$uid"] } } },
              { $project: { name: 1, email: 1 } },
            ],
            as: "applicantRows",
          },
        },
        {
          $project: {
            businessName: 1,
            status: 1,
            createdAt: 1,
            rejectionReason: 1,
            applicant: { $arrayElemAt: ["$applicantRows", 0] },
          },
        },
      ])
      .toArray(),
  ]);

  return {
    totalUsers: Number(userTotals?.total ?? 0),
    totalSellers: sellerRows.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
    sellers,
    listingsByStatus,
    totalListings: Object.values(listingsByStatus).reduce((sum, count) => sum + count, 0),
    totalPendingListings: listingsByStatus.pending,
    totalOrders: Number(orderTotals?.totalOrders ?? 0),
    revenue: Number(paymentTotals?.revenue ?? 0),
    monthlyOrders,
    monthlyRevenue: monthlyRevenueRows
      .map((row) => ({
        month: String(row._id),
        revenue: Number(row.revenue ?? 0),
        orders: Number(row.orders ?? 0),
      }))
      .reverse(),
    monthlyListings,
    monthlyApprovals,
    popularCategories: popularCategories.map((row) => ({
      category: row._id ?? "Uncategorised",
      orders: Number(row.orders ?? 0),
    })),
    pendingApplications: Number(pendingApplications?.count ?? 0),
    recentOrders,
    recentApplications,
  };
};
