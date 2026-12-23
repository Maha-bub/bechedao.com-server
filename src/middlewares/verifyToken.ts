import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { createRemoteJWKSet, jwtVerify } from "jose";

import { getDb } from "../config/db.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

// The user as loaded from the database on every request, so approvals and
// bans apply immediately without waiting for tokens to expire.
export type AuthUser = {
  _id: ObjectId;
  id: string;
  email: string;
  name: string;
  role: string;
  sellerStatus?: string;
  isBanned: boolean;
};

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// Better Auth publishes its public keys at ${baseURL}/api/auth/jwks and
// signs tokens with issuer = audience = BETTER_AUTH_BASE_URL (= CLIENT_URL).
const jwks = createRemoteJWKSet(
  new URL(`${env.clientUrl}/api/auth/jwks`),
);

const unauthorized = (res: Response, message: string) =>
  res.status(401).json({ success: false, message, data: null });

// Verifies the Bearer token (signature, issuer, audience, expiry), then
// loads the user from the database by the token subject.
export const verifyToken = async (
  req: Request,
  res: Response,
  next: (error?: unknown) => void,
) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return unauthorized(res, "Authentication required");
  }

  let sub: string | undefined;
  try {
    const { payload } = await jwtVerify(header.slice(7), jwks, {
      issuer: env.clientUrl,
      audience: env.clientUrl,
    });
    sub = payload.sub;
  } catch {
    return unauthorized(res, "Invalid or expired token");
  }

  if (!sub || !ObjectId.isValid(sub)) {
    return unauthorized(res, "Invalid token subject");
  }

  // Everything from here on uses the database, not the token claims.
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: new ObjectId(sub) });
  if (!user) {
    return unauthorized(res, "Account no longer exists");
  }
  if (user.isBanned) {
    return unauthorized(res, "Account is banned");
  }

  req.user = {
    _id: user._id,
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role ?? "user",
    sellerStatus: user.sellerStatus,
    isBanned: user.isBanned ?? false,
  };

  next();
};

// For controllers that ran behind verifyToken: gives them the user without
// an `if (!req.user)` check on every handler.
export const authUser = (req: Request): AuthUser => {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }
  return req.user;
};
