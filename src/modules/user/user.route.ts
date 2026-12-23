import { Router } from "express";

import { verifyToken } from "../../middlewares/verifyToken.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getMe } from "./user.controller.js";

export const userRouter = Router();

// Fixed paths (/me, /me/wishlist) are declared before /:id.
userRouter.get("/me", verifyToken, catchAsync(getMe));
