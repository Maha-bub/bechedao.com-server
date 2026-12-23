import { ipKeyGenerator, rateLimit } from "express-rate-limit";

// Section 3: chat requests arrive from the Next.js server, so every
// request shares one socket address. The visitor's real IP is
// forwarded in x-forwarded-for instead, and the limit keys on that.
export const chatLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  // The key above reads the header itself, so the library's own
  // "you forgot trust proxy" check would only produce noise.
  validate: { xForwardedForHeader: false },
  keyGenerator: (req) => {
    const forwarded = req.headers["x-forwarded-for"];
    const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    const visitor = first?.split(",")[0]?.trim();
    const address = visitor || req.ip || req.socket.remoteAddress || "unknown";
    return ipKeyGenerator(address);
  },
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many chat requests. Please wait a minute and try again.",
      data: null,
    });
  },
});
