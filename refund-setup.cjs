// Phase-4 test helper: confirms a real Stripe test PaymentIntent with
// the pm_card_visa test card, then records it as the paid payment of
// order O2 so the admin refund endpoint can be exercised end to end.
require("dotenv").config();

const Stripe = require("stripe");
const { MongoClient, ObjectId } = require("mongodb");

const O2 = process.argv[2];
if (!O2) throw new Error("usage: node refund-setup.cjs <orderId>");

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

(async () => {
  const pi = await stripe.paymentIntents.create({
    amount: 200000, // 2000 BDT = the price of listing two
    currency: "bdt",
    payment_method: "pm_card_visa",
    confirm: true,
    automatic_payment_methods: { enabled: true, allow_redirects: "never" },
  });
  console.log("PAYMENT_INTENT", pi.id, pi.status);

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db(process.env.DB_NAME);

  await db.collection("payments").insertOne({
    orderId: O2,
    transactionId: `txn_refund_test_${Date.now()}`,
    amount: 2000,
    currency: "bdt",
    status: "paid",
    checkoutSessionId: "",
    paymentIntentId: pi.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  console.log("PAID_PAYMENT_DOC inserted for order", O2);

  await client.close();
})().catch((error) => {
  console.error("FAILED:", error.message);
  process.exit(1);
});
