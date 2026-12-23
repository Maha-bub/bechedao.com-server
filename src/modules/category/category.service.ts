import type { ObjectId } from "mongodb";

import { getDb } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";

// Public list, searchable and paginated for marketplace and admin screens.
export const listCategories = async (query: {
  search?: string;
  page: number;
  limit: number;
}) => {
  const db = await getDb();
  const filter = query.search
    ? { name: { $regex: query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } }
    : {};
  const [items, total] = await Promise.all([
    db.collection("categories").find(filter).sort({ name: 1 })
      .skip((query.page - 1) * query.limit).limit(query.limit).toArray(),
    db.collection("categories").countDocuments(filter),
  ]);
  return { items, total };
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

// Admin deletes a category — refused while listings still use it.
export const deleteCategory = async (id: ObjectId) => {
  const db = await getDb();
  const existing = await db
    .collection("categories")
    .findOne({ _id: id });
  if (!existing) {
    throw new AppError(404, "Category not found");
  }

  const listings = await db
    .collection("listings")
    .countDocuments({ category: existing.name });
  if (listings > 0) {
    throw new AppError(
      409,
      `Cannot delete: ${listings} listing(s) still use this category`,
    );
  }

  await db.collection("categories").deleteOne({ _id: id });
  return { _id: id, name: existing.name };
};
