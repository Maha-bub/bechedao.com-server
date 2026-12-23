import type { NextFunction, Request, Response } from "express";

import { AppError } from "../utils/AppError.js";

// Anything that reaches this is an unknown URL.
export const notFound = (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    data: null,
  });
};

// Final stop for every error: thrown AppError keeps its status code,
// anything else becomes a 500 (and is logged).
export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const message = err instanceof Error ? err.message : "Something went wrong";

  if (statusCode >= 500) {
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    data: null,
  });
};
