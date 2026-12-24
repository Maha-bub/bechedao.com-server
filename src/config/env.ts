import "dotenv/config";

// All settings live here. Everything else imports `env` — no process.env
// reads anywhere else in the code.
export const env = {
  port: Number(process.env.PORT ?? 5000),
  mongodbUri: process.env.MONGODB_URI ?? "",
  dbName: process.env.DB_NAME ?? "bechedaoDB",
  clientUrl: process.env.CLIENT_URL ?? "http://localhost:3000",
  serverUrl: process.env.SERVER_URL ?? "http://localhost:5000",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  sellerPremiumPriceBdt: Number(process.env.SELLER_PREMIUM_PRICE_BDT ?? 0),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  // `||` (not `??`) so an empty GEMINI_MODEL= line still falls back
  // to the default model.
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.8-flash",
};

if (!env.mongodbUri) {
  throw new Error(
    "MONGODB_URI is not set. Copy .env.example to .env and fill in your MongoDB connection string.",
  );
}

