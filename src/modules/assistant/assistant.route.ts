import { Router } from "express";

import { chatLimiter } from "../../middlewares/rateLimit.js";
import { validateBody } from "../../middlewares/validate.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { postChat } from "./assistant.controller.js";
import { chatSchema } from "./assistant.validation.js";

export const assistantRouter = Router();

// Public: the Bechedaw Assistant. Rate limited per visitor IP, then
// body-validated (section 3).
assistantRouter.post(
  "/chat",
  chatLimiter,
  validateBody(chatSchema),
  catchAsync(postChat),
);
