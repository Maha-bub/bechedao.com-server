import type { RequestHandler } from "express";

// Wraps an async route handler so a rejected promise reaches the error
// handler instead of hanging the request.
export const catchAsync =
  (handler: RequestHandler): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
