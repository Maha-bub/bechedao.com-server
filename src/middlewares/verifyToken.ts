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
  premiumStatus?: string;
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

// Verifies signature, issuer, audience and expiry, then loads the user
// from the database by the token subject. Throws AppError(401) with a
// specific message when anything is wrong.
const authenticate = async (token: string): Promise<AuthUser> => {
  let subject: string | undefined;
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: env.clientUrl,
      audience: env.clientUrl,
    });
    subject = payload.sub;
  } catch {
    throw new AppError(401, "Invalid or expired token");
  }

  if (!subject || !ObjectId.isValid(subject)) {
    throw new AppError(401, "Invalid token subject");
  }

  // Everything from here on uses the database, not the token claims.
  const db = await getDb();
  const user = await db
    .collection("users")
    .findOne({ _id: new ObjectId(subject) });
  if (!user) {
    throw new AppError(401, "Account no longer exists");
  }
  if (user.isBanned) {
    throw new AppError(401, "Account is banned");
  }

  return {
    _id: user._id,
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role ?? "user",
    sellerStatus: user.sellerStatus,
    premiumStatus: user.premiumStatus,
    isBanned: user.isBanned ?? false,
  };
};

// Required auth: Bearer token or 401 (through the error handler).
export const verifyToken = async (
  req: Request,
  res: Response,
  next: (error?: unknown) => void,
) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw new AppError(401, "Authentication required");
    }
    req.user = await authenticate(header.slice(7));
    next();
  } catch (error) {
    next(error);
  }
};

// Optional auth for public endpoints: a valid token personalizes the
// response (own non-public rows become visible); a missing, invalid or
// banned token simply means "anonymous".
export const optionalToken = async (
  req: Request,
  _res: Response,
  next: (error?: unknown) => void,
) => {
  try {
    const header = req.headers.authorization;
    if (header?.startsWith("Bearer ")) {
      req.user = await authenticate(header.slice(7));
    }
    next();
  } catch {
    next();
  }
};

// For controllers that ran behind verifyToken: gives them the user without
// an `if (!req.user)` check on every handler.
export const authUser = (req: Request): AuthUser => {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }
  return req.user;
};
