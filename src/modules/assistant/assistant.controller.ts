import type { Request, Response } from "express";

import { sendResponse } from "../../utils/sendResponse.js";
import { chat } from "./assistant.service.js";

// Public chat endpoint: always 200 with { reply, listings } — even a
// Gemini failure answers with the friendly fallback (section 3).
export const postChat = async (req: Request, res: Response) => {
  const result = await chat(req.body);
  sendResponse(res, 200, "Assistant replied", result);
};
