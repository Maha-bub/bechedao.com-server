import { ObjectId } from "mongodb";

import { getDb } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";

// The signed-in user's notifications, newest first.
export const getMyNotifications = async (
  userId: string,
  page: number,
  limit: number,
) => {
  const db = await getDb();
  const filter = { userId };
  const [items, total] = await Promise.all([
    db
      .collection("notifications")
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    db.collection("notifications").countDocuments(filter),
  ]);
  return { items, total };
};

// Mark one of my notifications as read.
export const markRead = async (id: ObjectId, userId: string) => {
  const db = await getDb();
  const result = await db.collection("notifications").updateOne(
    { _id: id, userId },
    { $set: { read: true } },
  );
  if (result.matchedCount === 0) {
    throw new AppError(404, "Notification not found");
  }
  return db.collection("notifications").findOne({ _id: id, userId });
};
