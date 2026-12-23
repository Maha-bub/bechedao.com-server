const Stripe = require("stripe");

const stripe = new Stripe("sk_test_x");
const body = '{"a":1}';

try {
  const sig = stripe.webhooks.generateTestHeaderString({
    payload: body,
    secret: "",
  });
  console.log("GEN:", sig);
  const ev = stripe.webhooks.constructEvent(body, sig, "");
  console.log("CONSTRUCT OK:", ev.type);
} catch (e) {
  console.log("ERR:", e.message);
}

// Also compare with what our HMAC computation produces.
const crypto = require("node:crypto");
const ts = Math.floor(Date.now() / 1000);
const mine = crypto
  .createHmac("sha256", "")
  .update(`${ts}.${body}`)
  .digest("hex");
const sdk = stripe.webhooks.generateTestHeaderString({
  payload: body,
  secret: "",
  timestamp: ts,
});
console.log("MINE:", `t=${ts},v1=${mine}`);
console.log("SDK :", sdk);
console.log("MATCH:", `t=${ts},v1=${mine}` === sdk);
