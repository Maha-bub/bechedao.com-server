import "dotenv/config";
import { MongoClient } from "mongodb";

// One-time migration for the phase-2 auth changes. Idempotent:
// 1. renames the Better Auth `user` collection to `users` (user.modelName)
// 2. rewrites role "buyer" -> "user"
// 3. backfills the new fields on existing documents
//    (isBanned, wishlist; existing sellers become "approved" because they
//    were active before the approval flow existed)
//
// Run: npm.cmd exec tsx src/scripts/migrate-buyer-to-user.ts

const uri = process.env.MONGODB_URI;
if (!uri) {
  throw new Error("MONGODB_URI is not set. Copy .env.example to .env first.");
}

const client = new MongoClient(uri);

const run = async () => {
  await client.connect();
  const db = client.db(process.env.DB_NAME ?? "bechedaoDB");

  const names = (await db.listCollections().toArray()).map((c) => c.name);
  const oldUsers = names.includes("user") ? db.collection("user") : null;
  const users = db.collection("users");

  if (oldUsers) {
    const oldCount = await oldUsers.countDocuments();
    const newCount = await users.countDocuments();
    if (newCount === 0) {
      // Target missing or empty (an empty `users` can exist from an index
      // build) — move every document across, then drop the old collection.
      const docs = await oldUsers.find().toArray();
      if (docs.length) await users.insertMany(docs);
      await oldUsers.drop();
      console.log(`moved ${docs.length} document(s): user -> users`);
    } else if (oldCount > 0) {
      throw new Error(
        "Both `user` and `users` contain documents — merge them manually first.",
      );
    } else {
      await oldUsers.drop();
      console.log("dropped empty old collection: user");
    }
  } else {
    console.log("collection users already in place");
  }

  const roles = await users.updateMany(
    { role: "buyer" },
    { $set: { role: "user" } },
  );
  console.log(`role buyer -> user: ${roles.modifiedCount} document(s)`);

  const banned = await users.updateMany(
    { isBanned: { $exists: false } },
    { $set: { isBanned: false } },
  );
  console.log(`isBanned backfill: ${banned.modifiedCount} document(s)`);

  const wishlist = await users.updateMany(
    { wishlist: { $exists: false } },
    { $set: { wishlist: [] } },
  );
  console.log(`wishlist backfill: ${wishlist.modifiedCount} document(s)`);

  const sellers = await users.updateMany(
    { role: "seller", sellerStatus: { $exists: false } },
    { $set: { sellerStatus: "approved" } },
  );
  console.log(
    `existing sellers marked approved: ${sellers.modifiedCount} document(s)`,
  );

  await client.close();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
