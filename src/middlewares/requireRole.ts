import type { Request, Response } from "express";

// Route guard: 401 if verifyToken did not run, 403 if the role is wrong.
export const requireRole =
  (...roles: string[]) =>
  (req: Request, res: Response, next: (error?: unknown) => void) => {
    if (!req.user) {
      return res
        .status(401)
        .json({ success: false, message: "Authentication required", data: null });
    }
    if (!roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ success: false, message: "Forbidden for this role", data: null });
    }
    next();
  };

// Approved sellers only: role must be seller with sellerStatus approved.
export const requireApprovedSeller = (
  req: Request,
  res: Response,
  next: (error?: unknown) => void,
) => {
  if (!req.user) {
    return res
      .status(401)
      .json({ success: false, message: "Authentication required", data: null });
  }
  if (req.user.role !== "seller" || req.user.sellerStatus !== "approved") {
    return res
      .status(403)
      .json({ success: false, message: "Seller approval required", data: null });
  }
  next();
};

// Listing creation and editing require an approved seller with paid premium.
export const requirePremiumSeller = (
  req: Request,
  res: Response,
  next: (error?: unknown) => void,
) => {
  if (!req.user) {
    return res
      .status(401)
      .json({ success: false, message: "Authentication required", data: null });
  }
  if (req.user.role !== "seller" || req.user.sellerStatus !== "approved") {
    return res
      .status(403)
      .json({ success: false, message: "Seller approval required", data: null });
  }
  if (req.user.premiumStatus !== "active") {
    return res
      .status(403)
      .json({ success: false, message: "Active seller premium is required", data: null });
  }
  next();
};
