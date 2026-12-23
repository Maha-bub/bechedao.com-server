import Stripe from "stripe";

import { env } from "../config/env.js";

// One Stripe client for the whole server (test mode keys in .env).
export const stripe = new Stripe(env.stripeSecretKey);
