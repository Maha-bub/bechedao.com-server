import { ObjectId } from "mongodb";

import { getDb } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";
import { notify } from "../../utils/notify.js";

// Apply to become a seller. One pending application at a time, and an
// already approved seller cannot apply again.
export const createApplication = async (
  userId: string,
  input: {
    businessName: string;
    businessDescription: string;
    phone?: string;
    documentUrls?: string[];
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
    if (latest.businessName || latest.businessDescription) {
      throw new AppError(409, "You already have a pending application");
    }
    await db.collection("sellerApplications").updateOne(
      { _id: latest._id, status: "pending" },
      {
        $set: {
          businessName: input.businessName,
          businessDescription: input.businessDescription,
          phone: input.phone ?? "",
          documentUrls: input.documentUrls ?? [],
          updatedAt: new Date(),
        },
      },
    );
    return db.collection("sellerApplications").findOne({ _id: latest._id });
  }

  const now = new Date();
  const application = {
    userId,
    businessName: input.businessName,
    businessDescription: input.businessDescription,
    phone: input.phone ?? "",
    documentUrls: input.documentUrls ?? [],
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

// Admin: applications, newest first, optional status filter.
export const listApplications = async (
  status: string | undefined,
  search: string | undefined,
  page: number,
  limit: number,
) => {
  const db = await getDb();
  const filter: Record<string, unknown> = status ? { status } : {};
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = { $regex: escaped, $options: "i" };
    const matchingUsers = await db
      .collection("users")
      .find({ $or: [{ name: pattern }, { email: pattern }] }, { projection: { _id: 1 } })
      .toArray();
    filter.$or = [
      { businessName: pattern },
      { businessDescription: pattern },
      { phone: pattern },
      { userId: { $in: matchingUsers.map((user) => user._id.toString()) } },
    ];
  }
  const [items, total] = await Promise.all([
    db
      .collection("sellerApplications")
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    db.collection("sellerApplications").countDocuments(filter),
  ]);
  const applicantIds = items
    .map((application) => application.userId)
    .filter((userId): userId is string => typeof userId === "string" && ObjectId.isValid(userId))
    .map((userId) => new ObjectId(userId));
  const applicants = await db
    .collection("users")
    .find({ _id: { $in: applicantIds } }, {
      projection: { name: 1, email: 1, phone: 1, role: 1, sellerStatus: 1 },
    })
    .toArray();
  const byId = new Map(applicants.map((applicant) => [applicant._id.toString(), applicant]));
  return {
    items: items.map((application) => ({
      ...application,
      applicant: byId.get(application.userId) ?? null,
    })),
    total,
  };
};

// Admin decides an application.
//  approve -> role = seller, sellerStatus = approved
//  reject  -> registered-as-seller: sellerStatus = rejected;
//             upgrade request: role stays user.
// Either way the applicant gets a notification.
export const decideApplication = async (
  id: ObjectId,
  status: "approved" | "rejected",
  reason?: string,
) => {
  const db = await getDb();
  const application = await db
    .collection("sellerApplications")
    .findOne({ _id: id });
  if (!application) {
    throw new AppError(404, "Application not found");
  }
  if (application.status !== "pending") {
    throw new AppError(409, "This application was already decided");
  }
  if (status === "approved" && (!application.businessName || !application.businessDescription)) {
    throw new AppError(409, "The applicant must complete business details before approval");
  }

  const user = await db
    .collection("users")
    .findOne({ _id: new ObjectId(application.userId) });
  if (!user) {
    throw new AppError(404, "Applicant no longer exists");
  }

  const now = new Date();
  if (status === "approved") {
    await db.collection("users").updateOne(
      { _id: user._id },
      { $set: { role: "seller", sellerStatus: "approved", updatedAt: now } },
    );
    await notify(
      db,
      application.userId,
      "Seller application approved",
      "Your seller application was approved. You can now create listings.",
      "application",
    );
  } else {
    if (user.role === "seller") {
      await db
        .collection("users")
        .updateOne(
          { _id: user._id },
          { $set: { sellerStatus: "rejected", updatedAt: now } },
        );
    }
    await notify(
      db,
      application.userId,
      "Seller application rejected",
      `Your seller application was rejected. Reason: ${reason}`,
      "application",
    );
  }

  await db.collection("sellerApplications").updateOne(
    { _id: id },
    {
      $set: {
        status,
        updatedAt: now,
        ...(status === "rejected" && { rejectionReason: reason }),
      },
      ...(status === "approved" && { $unset: { rejectionReason: "" } }),
    },
  );
  return db.collection("sellerApplications").findOne({ _id: id });
};
