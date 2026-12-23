import { Router } from "express";

import { requireRole } from "../../middlewares/requireRole.js";
import { validateBody } from "../../middlewares/validate.js";
import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  deleteMyWishlist,
  getMe,
  getUser,
  getUsers,
  getMyWishlist,
  patchMe,
  patchUserBan,
  patchUserPromote,
  postMyWishlist,
} from "./user.controller.js";
import {
  banSchema,
  profileUpdateSchema,
  promoteSchema,
  wishlistItemSchema,
} from "./user.validation.js";

export const userRouter = Router();

// Fixed paths (/me, /me/wishlist) are declared before /:id.
userRouter.get("/me", verifyToken, catchAsync(getMe));
userRouter.patch(
  "/me",
  verifyToken,
  validateBody(profileUpdateSchema),
  catchAsync(patchMe),
);
userRouter.get("/me/wishlist", verifyToken, catchAsync(getMyWishlist));
userRouter.post(
  "/me/wishlist",
  verifyToken,
  validateBody(wishlistItemSchema),
  catchAsync(postMyWishlist),
);
userRouter.delete(
  "/me/wishlist",
  verifyToken,
  validateBody(wishlistItemSchema),
  catchAsync(deleteMyWishlist),
);

// Admin list of every user.
userRouter.get(
  "/",
  verifyToken,
  requireRole("admin"),
  catchAsync(getUsers),
);

// Admin: one user with their orders.
userRouter.get(
  "/:id",
  verifyToken,
  requireRole("admin"),
  catchAsync(getUser),
);

// Admin: ban or unban ({ banned: boolean }, default true).
userRouter.patch(
  "/:id/ban",
  verifyToken,
  requireRole("admin"),
  validateBody(banSchema),
  catchAsync(patchUserBan),
);

// Admin: promote to seller (auto-approves) or admin.
userRouter.patch(
  "/:id/promote",
  verifyToken,
  requireRole("admin"),
  validateBody(promoteSchema),
  catchAsync(patchUserPromote),
);
