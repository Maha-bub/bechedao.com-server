import { ObjectId, type Document } from "mongodb";

import { getDb } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";

// The signed-in user's own profile, straight from the database.
export const getOwnProfile = async (id: ObjectId) => {
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: id });
  if (!user) {
    throw new AppError(404, "User not found");
  }
  return user;
};

// Edit own profile. Only the editable fields from the validation schema
// arrive here — role, sellerStatus, isBanned and wishlist never do.
export const updateOwnProfile = async (
  id: ObjectId,
  input: Record<string, unknown>,
) => {
  const db = await getDb();
  const result = await db.collection("users").updateOne(
    { _id: id },
    { $set: { ...input, updatedAt: new Date() } },
  );
  if (result.matchedCount === 0) {
    throw new AppError(404, "User not found");
  }
  return getOwnProfile(id);
};

// Wishlist ids are stored as strings (Better Auth field). Return the
// listing documents they point at — approved and not deleted only.
export const getWishlist = async (id: ObjectId) => {
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: id });
  if (!user) {
    throw new AppError(404, "User not found");
  }

  const ids = (user.wishlist ?? [])
    .filter(
      (value: unknown) =>
        typeof value === "string" && ObjectId.isValid(value),
    )
    .map((value: string) => new ObjectId(value));
  if (ids.length === 0) return [];

  return db
    .collection("listings")
    .find({ _id: { $in: ids }, status: "approved", isDeleted: false })
    .toArray();
};

// Add a listing to the wishlist. Duplicates are ignored ($addToSet).
export const addToWishlist = async (id: ObjectId, listingId: ObjectId) => {
  const db = await getDb();
  const listing = await db
    .collection("listings")
    .findOne({ _id: listingId, status: "approved", isDeleted: false });
  if (!listing) {
    throw new AppError(404, "Listing not found");
  }

  await db
    .collection("users")
    .updateOne({ _id: id }, { $addToSet: { wishlist: listingId.toString() } });
  return getWishlist(id);
};

// Remove a listing from the wishlist ($pull ignores unknown ids).
export const removeFromWishlist = async (id: ObjectId, listingId: ObjectId) => {
  const db = await getDb();
  const update: Document = { $pull: { wishlist: listingId.toString() } };
  await db.collection("users").updateOne({ _id: id }, update);
  return getWishlist(id);
};

type UserListQuery = {
  search?: string;
  role?: string;
  sellerStatus?: string;
  isBanned?: boolean;
  page: number;
  limit: number;
};

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Admin: search and filter safe user fields, newest first, paginated.
export const listUsers = async (query: UserListQuery) => {
  const db = await getDb();
  const filter: Record<string, unknown> = {};
  if (query.role) filter.role = query.role;
  if (query.sellerStatus) filter.sellerStatus = query.sellerStatus;
  if (query.isBanned !== undefined) filter.isBanned = query.isBanned;
  if (query.search) {
    const pattern = { $regex: escapeRegex(query.search), $options: "i" };
    filter.$or = [{ name: pattern }, { email: pattern }];
  }
  const [items, total] = await Promise.all([
    db
      .collection("users")
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .project({ name: 1, email: 1, image: 1, role: 1, sellerStatus: 1, premiumStatus: 1, isBanned: 1, createdAt: 1 })
      .toArray(),
    db.collection("users").countDocuments(filter),
  ]);
  return { items, total };
};

// Admin: one user plus the orders they placed or received.
export const getUserWithOrders = async (id: ObjectId) => {
  const db = await getDb();
  const user = await db.collection("users").findOne(
    { _id: id },
    {
      projection: {
        name: 1,
        email: 1,
        image: 1,
        role: 1,
        sellerStatus: 1,
        premiumStatus: 1,
        isBanned: 1,
        createdAt: 1,
        phone: 1,
        address: 1,
        businessName: 1,
        businessDescription: 1,
      },
    },
  );
  if (!user) {
    throw new AppError(404, "User not found");
  }

  const userId = id.toString();
  const [orders, sellerApplication] = await Promise.all([
    db
      .collection("orders")
      .find(
        { $or: [{ buyerId: userId }, { sellerId: userId }] },
        {
          projection: {
            listingId: 1,
            title: 1,
            image: 1,
            price: 1,
            status: 1,
            paymentStatus: 1,
            createdAt: 1,
          },
        },
      )
      .sort({ createdAt: -1 })
      .toArray(),
    db
      .collection("sellerApplications")
      .findOne({ userId }, { sort: { createdAt: -1 } }),
  ]);

  return { ...user, orders, sellerApplication };
};

// Admin bans or unbans an account. verifyToken reads isBanned from the
// database, so the change takes effect on the very next request.
export const setBan = async (
  id: ObjectId,
  banned: boolean,
  actorId: ObjectId,
) => {
  const db = await getDb();
  if (id.equals(actorId)) {
    throw new AppError(409, "You cannot change your own account ban status");
  }
  const target = await db.collection("users").findOne({ _id: id });
  if (!target) {
    throw new AppError(404, "User not found");
  }
  if (banned && target.role === "admin") {
    throw new AppError(409, "Admin accounts cannot be banned");
  }
  const result = await db.collection("users").updateOne(
    { _id: id },
    { $set: { isBanned: banned, updatedAt: new Date() } },
  );
  if (result.matchedCount === 0) {
    throw new AppError(404, "User not found");
  }
  return db.collection("users").findOne({ _id: id });
};

// Admin promotes a user. seller also flips sellerStatus to approved so
// requireApprovedSeller lets them straight in.
export const promoteUser = async (
  id: ObjectId,
  role: "seller" | "admin",
  actorId: ObjectId,
) => {
  const db = await getDb();
  if (id.equals(actorId)) {
    throw new AppError(409, "You cannot change your own account role");
  }
  const target = await db.collection("users").findOne({ _id: id });
  if (!target) {
    throw new AppError(404, "User not found");
  }
  if (target.role === "admin") {
    throw new AppError(409, "Admin accounts cannot be changed through promotion");
  }
  const set: Document =
    role === "seller"
      ? { role, sellerStatus: "approved" }
      : { role };
  await db
    .collection("users")
    .updateOne({ _id: id }, { $set: { ...set, updatedAt: new Date() } });
  return db.collection("users").findOne({ _id: id });
};
