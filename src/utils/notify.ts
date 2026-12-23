import type { Db } from "mongodb";

// One small notification document. Created for application and listing
// decisions (phase 3) and order/payment events (phase 4).
export const notify = async (
  db: Db,
  userId: string,
  title: string,
  message: string,
  type: string,
) => {
  await db.collection("notifications").insertOne({
    userId,
    type,
    title,
    message,
    read: false,
    createdAt: new Date(),
  });
};
