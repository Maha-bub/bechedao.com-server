import type { RequestHandler } from "express";
import { ObjectId } from "mongodb";
import type { ZodType } from "zod";

import { AppError } from "../utils/AppError.js";

// Parse a value with a zod schema, or throw a 400 the error handler
// understands. Used for bodies (via validateBody) and for query strings
// (called directly in the controller — Express 5 keeps req.query read-only).
export const parse = <T>(
  schema: ZodType<T>,
  value: unknown,
  label: string,
): T => {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new AppError(400, `${label}: ${issue ? issue.message : "invalid"}`);
  }
  return result.data;
};

// Middleware form: validates and replaces req.body with the typed value.
export const validateBody =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    try {
      req.body = parse(schema, req.body, "Invalid body");
      next();
    } catch (error) {
      next(error);
    }
  };

// Route params are always strings — turn them into an ObjectId or 400.
// Express 5 types a param as `string | string[]`, hence the check.
export const parseId = (value: string | string[]): ObjectId => {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !ObjectId.isValid(raw)) {
    throw new AppError(400, "Invalid id");
  }
  return new ObjectId(raw);
};
