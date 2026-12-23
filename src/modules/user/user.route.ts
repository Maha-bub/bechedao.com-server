import { Router } from "express";

import { verifyToken } from "../../middlewares/verifyToken.js";
import { validateBody } from "../../middlewares/validate.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getMe, getMyWishlist, patchMe } from "./user.controller.js";
import { profileUpdateSchema } from "./user.validation.js";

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
