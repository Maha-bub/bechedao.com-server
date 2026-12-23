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
