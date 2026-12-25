// Temporary Phase A setup: give the test seller an active premium so
// listing creation can be exercised end to end. Not committed.
import "dotenv/config";
import { getDb, closeDb } from "../config/db.js";

const db = await getDb();
const result = await db.collection("users").updateOne(
  { email: "phase3seller@test.com" },
  { $set: { premiumStatus: "active" } },
);
console.log("matched:", result.matchedCount, "modified:", result.modifiedCount);

const seller = await db.collection("users").findOne(
  { email: "phase3seller@test.com" },
  { projection: { email: 1, role: 1, sellerStatus: 1, premiumStatus: 1 } },
);
console.log("seller now:", JSON.stringify(seller));

await closeDb();
