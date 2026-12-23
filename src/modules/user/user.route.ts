import { Router } from "express";

import { verifyToken } from "../../middlewares/verifyToken.js";
import { validateBody } from "../../middlewares/validate.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  deleteMyWishlist,
  getMe,
  getMyWishlist,
  patchMe,
  postMyWishlist,
} from "./user.controller.js";
import { profileUpdateSchema, wishlistItemSchema } from "./user.validation.js";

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
