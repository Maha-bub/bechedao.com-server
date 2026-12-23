import type { ObjectId } from "mongodb";

import { getDb } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";

// Public list, alphabetical.
export const listCategories = async () => {
  const db = await getDb();
  return db.collection("categories").find({}).sort({ name: 1 }).toArray();
};

// Admin creates a category; names must be unique.
export const createCategory = async (input: {
  name: string;
  image?: string;
  description?: string;
}) => {
  const db = await getDb();
  const existing = await db
    .collection("categories")
    .findOne({ name: input.name });
  if (existing) {
    throw new AppError(409, "A category with this name already exists");
  }

  const now = new Date();
  const category = {
    name: input.name,
    image: input.image ?? "",
    description: input.description ?? "",
    createdAt: now,
    updatedAt: now,
  };
  const result = await db.collection("categories").insertOne(category);
  return { _id: result.insertedId, ...category };
};

// Admin edits a category. A rename is also applied to every listing that
// still references the old name.
export const updateCategory = async (
  id: ObjectId,
  input: { name?: string; image?: string; description?: string },
) => {
  const db = await getDb();
  const existing = await db
    .collection("categories")
    .findOne({ _id: id });
  if (!existing) {
    throw new AppError(404, "Category not found");
  }

  if (input.name && input.name !== existing.name) {
    const duplicate = await db
      .collection("categories")
      .findOne({ name: input.name });
    if (duplicate) {
      throw new AppError(409, "A category with this name already exists");
    }
    await db
      .collection("listings")
      .updateMany(
        { category: existing.name },
        { $set: { category: input.name } },
      );
  }

  await db.collection("categories").updateOne(
    { _id: id },
    { $set: { ...input, updatedAt: new Date() } },
  );
  return db.collection("categories").findOne({ _id: id });
};
