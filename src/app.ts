import cors from "cors";
import express from "express";

import { getDb } from "./config/db.js";
import { env } from "./config/env.js";
import { errorHandler, notFound } from "./middlewares/errorHandler.js";
import { requireRole } from "./middlewares/requireRole.js";
import { verifyToken } from "./middlewares/verifyToken.js";
import { sendResponse } from "./utils/sendResponse.js";

export const app = express();

app.use(cors({ origin: env.clientUrl }));
app.use(express.json());

// GET /api/v1/health — is the API up, and can it reach the database?
app.get("/api/v1/health", async (_req, res) => {
  let database = "down";
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    database = "up";
  } catch {
    database = "down";
  }

  sendResponse(res, 200, "Bechedaw API is running", {
    status: "ok",
    database,
    uptime: Math.round(process.uptime()),
  });
});

// Phase-2 verification route: 401 without a valid token, 403 for a
// non-admin role, 200 with the database user for admins. Replaced by the
// real endpoints in phase 3.
app.get(
  "/api/v1/auth/me",
  verifyToken,
  requireRole("admin"),
  (req, res) => {
    sendResponse(res, 200, "Token verified", { user: req.user });
  },
);

app.use(notFound);
app.use(errorHandler);
