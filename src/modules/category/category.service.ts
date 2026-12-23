import { getDb } from "../../config/db.js";

// Public list, alphabetical.
export const listCategories = async () => {
  const db = await getDb();
  return db.collection("categories").find({}).sort({ name: 1 }).toArray();
};
