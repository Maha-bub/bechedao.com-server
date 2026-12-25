// Temporary read-only probe for Phase A verification. Not committed.
import "dotenv/config";
import { getDb, closeDb } from "../config/db.js";

const db = await getDb();
const users = await db.collection("users").find({}, { projection: { email: 1, role: 1, sellerStatus: 1, premiumStatus: 1, name: 1 } }).toArray();
console.log("USERS:");
for (const u of users) console.log(` - ${u.email} | role=${u.role} | sellerStatus=${u.sellerStatus ?? "-"} | premium=${u.premiumStatus ?? "-"}`);

const listings = await db.collection("listings").aggregate([
  { $group: { _id: { status: "$status", featured: "$featured" }, count: { $sum: 1 } } },
]).toArray();
console.log("LISTINGS by status/featured:", JSON.stringify(listings));

const apps = await db.collection("sellerApplications").aggregate([
  { $group: { _id: "$status", count: { $sum: 1 } } },
]).toArray();
const appCount = await db.collection("sellerApplications").countDocuments();
console.log("SELLER APPLICATIONS:", appCount, JSON.stringify(apps));

const orders = await db.collection("orders").countDocuments();
const categories = await db.collection("categories").countDocuments();
console.log("ORDERS:", orders, "| CATEGORIES:", categories);

await closeDb();
