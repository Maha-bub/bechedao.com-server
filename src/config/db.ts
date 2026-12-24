import { MongoClient, type Db } from "mongodb";

import { env } from "./env.js";

// One connection for the whole app. getDb() is called on every request but
// only connects the first time.
let client: MongoClient | null = null;

// Indexes that back the listing filters. createIndexes is idempotent, so
// running this on every startup is cheap and keeps fresh databases ready.
const ensureIndexes = async (db: Db): Promise<void> => {
  const listings = db.collection("listings");
  await Promise.all([
    listings.createIndex({ status: 1, isDeleted: 1, createdAt: -1 }),
    listings.createIndex({ status: 1, price: 1 }),
    listings.createIndex({ category: 1, status: 1 }),
    listings.createIndex({ sellerId: 1, isDeleted: 1 }),
    listings.createIndex({ featured: 1, status: 1 }),
    // Section 2.2: payments.transactionId is unique, reviews.orderId
    // is unique (review index added with the review module).
    db
      .collection("payments")
      .createIndex({ transactionId: 1 }, { unique: true }),
    db.collection("payments").createIndex({ orderId: 1 }),
    db.collection("payments").createIndex(
      { sellerId: 1, type: 1 },
      {
        unique: true,
        partialFilterExpression: { type: "seller_premium", status: "pending" },
      },
    ),
    // Section 2.2: one review per order.
    db
      .collection("reviews")
      .createIndex({ orderId: 1 }, { unique: true }),
    db.collection("reviews").createIndex({ sellerId: 1, createdAt: -1 }),
    db
      .collection("notifications")
      .createIndex({ userId: 1, read: 1, createdAt: -1 }),
  ]);
};

export const getDb = async (): Promise<Db> => {
  if (!client) {
    client = new MongoClient(env.mongodbUri);
    await client.connect();
    await ensureIndexes(client.db(env.dbName));
  }
  return client.db(env.dbName);
};

export const closeDb = async (): Promise<void> => {
  if (client) {
    await client.close();
    client = null;
  }
};
