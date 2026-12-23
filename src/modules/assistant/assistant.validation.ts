import { z } from "zod";

// POST /assistant/chat — the message is capped at 500 characters and
// the service only forwards the newest six history entries (section 3).
export const chatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "message is required")
    .max(500, "message cannot exceed 500 characters"),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      }),
    )
    .max(50)
    .optional()
    .default([]),
});
