import crypto from "node:crypto";
import { createSubscriber, getSubscriber, isActiveSubscriber, setSubscriberStatus } from "./db.js";

export const PLANS = {
  monthly: {
    id: "monthly",
    label: "Monthly",
    priceLabel: "$6 / month",
    detail: "Add restaurants, farms, markets, and grocers whenever you find them.",
  },
  annual: {
    id: "annual",
    label: "Annual",
    priceLabel: "$48 / year",
    detail: "Two months free. Best for regular contributors.",
  },
};

export function billingMode() {
  return process.env.STRIPE_SECRET_KEY ? "stripe" : "demo";
}

export function billingConfig() {
  return {
    mode: billingMode(),
    stripeReady: Boolean(process.env.STRIPE_SECRET_KEY),
    plans: Object.values(PLANS),
    note:
      billingMode() === "demo"
        ? "Preview mode: demo membership unlocks submissions instantly. Live payments can be connected later."
        : "Stripe keys are present. Checkout can be connected to live billing.",
  };
}

export function readToken(req) {
  const header = String(req.headers.authorization || "");
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return String(req.headers["x-rfv-token"] || req.body?.token || "").trim();
}

export function requireSubscriber(req, res, next) {
  const token = readToken(req);
  if (!isActiveSubscriber(token)) {
    return res.status(402).json({
      error: "An active Real Food Verified subscription is required to add a spot.",
      code: "subscription_required",
    });
  }
  req.subscriber = getSubscriber(token);
  next();
}

export function startDemoSubscription(plan) {
  if (!PLANS[plan]) {
    const err = new Error("Choose a monthly or annual plan.");
    err.status = 400;
    throw err;
  }
  const token = `rfv_${crypto.randomBytes(18).toString("hex")}`;
  return createSubscriber({ token, plan, provider: "demo" });
}

export function cancelDemoSubscription(token) {
  const sub = getSubscriber(token);
  if (!sub) {
    const err = new Error("No membership found for this session.");
    err.status = 404;
    throw err;
  }
  return setSubscriberStatus(token, "canceled");
}

export async function createStripeCheckout(_plan) {
  if (!process.env.STRIPE_SECRET_KEY) {
    const err = new Error("Stripe is not connected yet. Use demo membership in preview.");
    err.status = 503;
    throw err;
  }
  const err = new Error("Stripe checkout is scaffolded and ready for price IDs, but live billing is not enabled in this preview.");
  err.status = 501;
  throw err;
}
