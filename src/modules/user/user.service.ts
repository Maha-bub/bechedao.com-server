import type { ObjectId } from "mongodb";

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
