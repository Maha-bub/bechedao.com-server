import { ObjectId, type Document } from "mongodb";

import { getDb } from "../../config/db.js";
import type { AuthUser } from "../../middlewares/verifyToken.js";
import { AppError } from "../../utils/AppError.js";
import { notify } from "../../utils/notify.js";
// User text goes into $regex — escape the metacharacters first so a
// search for "c++" does not become an invalid pattern.
const escapeRegex = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Public rows are approved and not deleted. A logged-in user also sees
// their own non-public listings; an admin sees everything not deleted.
export const visibilityFilter = (user?: AuthUser): Document => {
  if (!user) return { status: "approved", isDeleted: false };
  if (user.role === "admin") return { isDeleted: false };
  return {
    isDeleted: false,
    $or: [{ status: "approved" }, { sellerId: user.id }],
  };
};

const attachSellerSummaries = async <T extends Document>(rows: T[]) => {
  const db = await getDb();
  const sellerIds = [...new Set(rows.map((row) => row.sellerId).filter(
    (id): id is string => typeof id === "string" && ObjectId.isValid(id),
  ))];
  if (!sellerIds.length) return rows.map((row) => ({ ...row, seller: null }));
  const sellers = await db.collection("users").find(
    { _id: { $in: sellerIds.map((id) => new ObjectId(id)) } },
    { projection: { name: 1, businessName: 1, sellerStatus: 1 } },
  ).toArray();
  const sellerById = new Map(sellers.map((seller) => [seller._id.toString(), seller]));
  return rows.map((row) => ({
    ...row,
    seller: row.sellerId ? sellerById.get(row.sellerId) ?? null : null,
  }));
};

export type ListingQuery = {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: string;
  location?: string;
  sort: "price_asc" | "price_desc" | "newest" | "popular";
  page: number;
  limit: number;
};

// The main browse query: filters, sort, pagination, meta totals.
export const searchListings = async (query: ListingQuery, user?: AuthUser) => {
  const db = await getDb();
  const filter: Document = visibilityFilter(user);

  if (query.category) filter.category = query.category;
  if (query.condition) filter.condition = query.condition;
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = {
      ...(query.minPrice !== undefined && { $gte: query.minPrice }),
      ...(query.maxPrice !== undefined && { $lte: query.maxPrice }),
    };
  }
  if (query.location) {
    filter.location = { $regex: escapeRegex(query.location), $options: "i" };
  }
  if (query.search) {
    // The visibility filter may already use $or at the top level, so the
    // search condition goes into $and instead of overwriting it.
    const pattern = { $regex: escapeRegex(query.search), $options: "i" };
    filter.$and = [
      ...(filter.$and ?? []),
      { $or: [{ title: pattern }, { description: pattern }] },
    ];
  }

  const sort: Document =
    query.sort === "price_asc"
      ? { price: 1 }
      : query.sort === "price_desc"
        ? { price: -1 }
        : query.sort === "popular"
          ? { views: -1 }
          : { createdAt: -1 };

  const [items, total] = await Promise.all([
    db
      .collection("listings")
      .find(filter)
      .sort(sort)
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
    db.collection("listings").countDocuments(filter),
  ]);

  return { items: await attachSellerSummaries(items), total };
};

// Homepage carousel: featured + visible, newest first, max 8.
export const getFeaturedListings = async (user?: AuthUser) => {
  const db = await getDb();
  const filter: Document = { ...visibilityFilter(user), featured: true };
  const listings = await db
    .collection("listings")
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(8)
    .toArray();
  return attachSellerSummaries(listings);
};

// One listing by id, respecting the same visibility rules as the list.
// Each fetch counts as a view (the "popular" sort uses it).
export const getListingById = async (id: ObjectId, user?: AuthUser) => {
  const db = await getDb();
  const listing = await db
    .collection("listings")
    .findOne({ _id: id, ...visibilityFilter(user) });
  if (!listing) {
    throw new AppError(404, "Listing not found");
  }

  await db
    .collection("listings")
    .updateOne({ _id: id }, { $inc: { views: 1 } });
  const [withSeller] = await attachSellerSummaries([listing]);
  return { ...withSeller, views: (listing.views ?? 0) + 1 };
};

// Approved seller: own listings (soft-deleted ones hidden), newest first.
export const getOwnListings = async (
  sellerId: string,
  page: number,
  limit: number,
) => {
  const db = await getDb();
  const filter = { sellerId, isDeleted: false };
  const [items, total] = await Promise.all([
    db
      .collection("listings")
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    db.collection("listings").countDocuments(filter),
  ]);
  return { items, total };
};

type ListingInput = {
  title: string;
  description: string;
  price: number;
  condition: string;
  location: string;
  category: string;
  images: string[];
};

// Approved seller creates a listing. The category must exist, and new
// listings always start as pending (admin approval).
export const createListing = async (sellerId: string, input: ListingInput) => {
  const db = await getDb();
  const category = await db
    .collection("categories")
    .findOne({ name: input.category });
  if (!category) {
    throw new AppError(400, "Unknown category");
  }

  const now = new Date();
  const listing = {
    sellerId,
    ...input,
    status: "pending",
    featured: false,
    isDeleted: false,
    views: 0,
    createdAt: now,
    updatedAt: now,
  };
  const result = await db.collection("listings").insertOne(listing);
  return { _id: result.insertedId, ...listing };
};

// Owner edits a listing. Rules: not deleted, no confirmed order, and an
// edit sends the listing back to pending for re-approval.
export const updateListing = async (
  id: ObjectId,
  sellerId: string,
  input: Partial<ListingInput>,
) => {
  if (Object.keys(input).length === 0) {
    throw new AppError(400, "No fields to update");
  }

  const db = await getDb();
  const listing = await db.collection("listings").findOne({ _id: id });
  if (!listing || listing.isDeleted) {
    throw new AppError(404, "Listing not found");
  }
  if (listing.sellerId !== sellerId) {
    throw new AppError(403, "This is not your listing");
  }

  const confirmedOrders = await db.collection("orders").countDocuments({
    listingId: id.toString(),
    status: { $in: ["confirmed", "shipped", "delivered"] },
  });
  if (confirmedOrders > 0) {
    throw new AppError(
      409,
      "This listing has a confirmed order and cannot be edited",
    );
  }

  if (input.category) {
    const category = await db
      .collection("categories")
      .findOne({ name: input.category });
    if (!category) {
      throw new AppError(400, "Unknown category");
    }
  }

  await db.collection("listings").updateOne(
    { _id: id },
    { $set: { ...input, status: "pending", updatedAt: new Date() } },
  );
  return db.collection("listings").findOne({ _id: id });
};

// Owner or admin deletes a listing. With orders attached it becomes a
// soft delete (isDeleted) so order history keeps working; without orders
// the document is removed outright.
export const deleteListing = async (id: ObjectId, user: AuthUser) => {
  const db = await getDb();
  const listing = await db.collection("listings").findOne({ _id: id });
  if (!listing || listing.isDeleted) {
    throw new AppError(404, "Listing not found");
  }
  const isOwner = listing.sellerId === user.id;
  if (user.role !== "admin" && !isOwner) {
    throw new AppError(403, "This is not your listing");
  }

  const orders = await db
    .collection("orders")
    .countDocuments({ listingId: id.toString() });
  if (orders > 0) {
    await db
      .collection("listings")
      .updateOne(
        { _id: id },
        { $set: { isDeleted: true, updatedAt: new Date() } },
      );
    return { _id: id, softDeleted: true };
  }

  await db.collection("listings").deleteOne({ _id: id });
  return { _id: id, softDeleted: false };
};

// Admin: every listing (including soft-deleted), optional status filter.
export type AdminListingQuery = {
  status?: string;
  search?: string;
  category?: string;
  sellerId?: string;
  page: number;
  limit: number;
};

export const adminListings = async (query: AdminListingQuery) => {
  const db = await getDb();
  const filter: Document = {};
  if (query.status) filter.status = query.status;
  if (query.category) filter.category = query.category;
  if (query.sellerId) filter.sellerId = query.sellerId;
  if (query.search) {
    const pattern = { $regex: escapeRegex(query.search), $options: "i" };
    const matchingSellers = await db
      .collection("users")
      .find({ $or: [{ name: pattern }, { email: pattern }] }, { projection: { _id: 1 } })
      .toArray();
    filter.$or = [
      { title: pattern },
      { description: pattern },
      { sellerId: { $in: matchingSellers.map((seller) => seller._id.toString()) } },
    ];
  }
  const [items, total] = await Promise.all([
    db
      .collection("listings")
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
    db.collection("listings").countDocuments(filter),
  ]);
  const sellerIds = [
    ...new Set(
      items
        .map((listing) => listing.sellerId)
        .filter((id): id is string => typeof id === "string" && ObjectId.isValid(id)),
    ),
  ];
  const sellers = await db
    .collection("users")
    .find({ _id: { $in: sellerIds.map((id) => new ObjectId(id)) } }, {
      projection: { name: 1, email: 1, role: 1, sellerStatus: 1 },
    })
    .toArray();
  const sellerById = new Map(sellers.map((seller) => [seller._id.toString(), seller]));
  return { items: items.map((listing) => ({ ...listing, seller: sellerById.get(listing.sellerId) ?? null })), total };
};

// Admin sets the status of a listing. approved/rejected notify the
// seller (section 2.4); sold is the marker for completed sales.
export const setListingStatus = async (
  id: ObjectId,
  status: "approved" | "rejected" | "sold",
  reason?: string,
  adminId?: string,
) => {
  const db = await getDb();
  const listing = await db.collection("listings").findOne({ _id: id });
  if (!listing || listing.isDeleted) {
    throw new AppError(404, "Listing not found");
  }
  const validTransition =
    (listing.status === "pending" && ["approved", "rejected"].includes(status)) ||
    (listing.status === "approved" && status === "sold");
  if (!validTransition) {
    throw new AppError(409, `Cannot change listing from ${listing.status} to ${status}`);
  }

  await db.collection("listings").updateOne(
    { _id: id },
    {
      $set: {
        status,
        updatedAt: new Date(),
        ...(status !== "sold" && {
          moderatedAt: new Date(),
          moderatedBy: adminId,
        }),
        ...(status === "rejected" && { rejectionReason: reason }),
      },
      ...(status !== "rejected" && { $unset: { rejectionReason: "" } }),
    },
  );

  if (status === "approved" || status === "rejected") {
    await notify(
      db,
      listing.sellerId,
      `Listing ${status}`,
      status === "rejected"
        ? `Your listing "${listing.title}" was rejected. Reason: ${reason}`
        : `Your listing "${listing.title}" was approved.`,
      "listing",
    );
  }

  return db.collection("listings").findOne({ _id: id });
};

// Admin features or unfeatures a listing for the home carousel.
export const setFeatured = async (id: ObjectId, featured: boolean) => {
  const db = await getDb();
  const result = await db.collection("listings").updateOne(
    { _id: id },
    { $set: { featured, updatedAt: new Date() } },
  );
  if (result.matchedCount === 0) {
    throw new AppError(404, "Listing not found");
  }
  return db.collection("listings").findOne({ _id: id });
};
