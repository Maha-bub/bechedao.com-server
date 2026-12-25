import cors from "cors";
import express from "express";

import { getDb } from "./config/db.js";
import { env } from "./config/env.js";
import { errorHandler, notFound } from "./middlewares/errorHandler.js";
import { assistantRouter } from "./modules/assistant/assistant.route.js";
import { categoryRouter } from "./modules/category/category.route.js";
import { listingRouter } from "./modules/listing/listing.route.js";
import { notificationRouter } from "./modules/notification/notification.route.js";
import { orderRouter } from "./modules/order/order.route.js";
import { postWebhook } from "./modules/payment/payment.controller.js";
import { paymentRouter } from "./modules/payment/payment.route.js";
import { reviewRouter } from "./modules/review/review.route.js";
import { sellerApplicationRouter } from "./modules/sellerApplication/sellerApplication.route.js";
import { statsRouter } from "./modules/stats/stats.route.js";
import { userRouter } from "./modules/user/user.route.js";
import { catchAsync } from "./utils/catchAsync.js";
import { sendResponse } from "./utils/sendResponse.js";

export const app = express();

app.use(cors({ origin: env.clientUrl }));

// The Stripe webhook needs the raw body for signature verification,
// so it is registered before express.json() (section 2.5).
app.post(
  "/api/v1/payments/webhook",
  express.raw({ type: "application/json" }),
  catchAsync(postWebhook),
);

app.use(express.json());

// GET /api/v1/health — is the API up, and can it reach the database?
app.get("/api/v1/health", async (_req, res) => {
  let database = "down";
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    database = "up";
  } catch {
    database = "down";
  }

  sendResponse(res, 200, "Bechedaw API is running", {
    status: "ok",
    database,
    uptime: Math.round(process.uptime()),
  });
});

// Phase 3: real endpoints start here, one router per module.
app.use("/api/v1/assistant", assistantRouter);
app.use("/api/v1/categories", categoryRouter);
app.use("/api/v1/users", userRouter);
app.use("/api/v1/seller-applications", sellerApplicationRouter);
app.use("/api/v1/listings", listingRouter);
app.use("/api/v1/notifications", notificationRouter);
app.use("/api/v1/orders", orderRouter);
app.use("/api/v1/payments", paymentRouter);
app.use("/api/v1/reviews", reviewRouter);
app.use("/api/v1/stats", statsRouter);

app.use(notFound);
app.use(errorHandler);
export default app;