import { ObjectId } from "mongodb";

import { getDb } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";

// Apply to become a seller. One pending application at a time, and an
// already approved seller cannot apply again.
export const createApplication = async (
  userId: string,
  input: {
    businessName: string;
    businessDescription: string;
    phone?: string;
  },
) => {
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: new ObjectId(userId) });
  if (!user) {
    throw new AppError(404, "User not found");
  }
  if (user.role === "seller" && user.sellerStatus === "approved") {
    throw new AppError(409, "You are already an approved seller");
  }

  const latest = await db
    .collection("sellerApplications")
    .findOne({ userId }, { sort: { createdAt: -1 } });
  if (latest?.status === "pending") {
    throw new AppError(409, "You already have a pending application");
  }

  const now = new Date();
  const application = {
    userId,
    businessName: input.businessName,
    businessDescription: input.businessDescription,
    phone: input.phone ?? "",
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };
  const result = await db
    .collection("sellerApplications")
    .insertOne(application);
  return { _id: result.insertedId, ...application };
};

// The signed-in user's latest application (null if none yet).
export const getOwnApplication = async (userId: string) => {
  const db = await getDb();
  return db
    .collection("sellerApplications")
    .findOne({ userId }, { sort: { createdAt: -1 } });
};
