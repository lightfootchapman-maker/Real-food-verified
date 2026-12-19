import crypto from "node:crypto";
import {
  createSubscriber,
  getSubscriber,
  getUserSubscription,
  isActiveSubscriber,
  isUserSubscribed,
  setSubscriberStatus,
  setUserSubscription,
} from "./db.js";
import { readSessionUser } from "./auth.js";

export const PLANS = {
  monthly: {
    id: "monthly",
    label: "Monthly",
    priceLabel: "$3.99 / month",
    detail: "Add restaurants, farms, markets, and grocers whenever you find them.",
    amountCents: 399,
    currency: "usd",
    interval: "month",
    stripePriceEnv: "STRIPE_PRICE_MONTHLY",
  },
  annual: {
    id: "annual",
    label: "Annual",
    priceLabel: "$25 / year",
    detail: "Saves ~48% compared with paying monthly, about $2.08/mo.",
    amountCents: 2500,
    currency: "usd",
    interval: "year",
    monthlyEquivalentLabel: "~$2.08/mo",
    savingsLabel: "Saves ~48%",
    stripePriceEnv: "STRIPE_PRICE_ANNUAL",
  },
};

export function billingMode() {
  return process.env.STRIPE_SECRET_KEY ? "stripe" : "demo";
}

export function billingConfig() {
  return {
    mode: billingMode(),
    stripeReady: Boolean(process.env.STRIPE_SECRET_KEY),
    plans: Object.values(PLANS).map((plan) => ({
      ...plan,
      stripePriceId: process.env[plan.stripePriceEnv] || null,
    })),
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
  const user = readSessionUser(req);
  if (user && isUserSubscribed(user.id)) {
    req.user = user;
    req.subscriber = getUserSubscription(user.id);
    next();
    return;
  }
  const token = readToken(req);
  if (!isActiveSubscriber(token)) {
    return res.status(user ? 402 : 401).json({
      error: user
        ? "An active Real Food Verified subscription is required to add a spot."
        : "Sign in with Google to manage Real Food Verified Plus.",
      code: user ? "subscription_required" : "auth_required",
    });
  }
  req.subscriber = getSubscriber(token);
  next();
}

export function startDemoSubscription(plan, user) {
  if (!PLANS[plan]) {
    const err = new Error("Choose a monthly or annual plan.");
    err.status = 400;
    throw err;
  }
  if (user) {
    const subscription = setUserSubscription(user.id, { plan, status: "active", provider: "demo" });
    return { token: "", plan: subscription.plan, status: subscription.status, provider: subscription.provider };
  }
  const token = `rfv_${crypto.randomBytes(18).toString("hex")}`;
  return createSubscriber({ token, plan, provider: "demo" });
}

export function cancelDemoSubscription(token, user) {
  if (user) {
    const current = getUserSubscription(user.id);
    if (!current) {
      const err = new Error("No membership found for this account.");
      err.status = 404;
      throw err;
    }
    return setUserSubscription(user.id, { plan: current.plan, status: "canceled", provider: current.provider });
  }
  const sub = getSubscriber(token);
  if (!sub) {
    const err = new Error("No membership found for this session.");
    err.status = 404;
    throw err;
  }
  return setSubscriberStatus(token, "canceled");
}

export function subscriptionStatus(req) {
  const user = readSessionUser(req);
  if (user) {
    const sub = getUserSubscription(user.id);
    return {
      active: Boolean(sub && sub.status === "active"),
      plan: sub?.plan || null,
      provider: sub?.provider || null,
      mode: billingMode(),
    };
  }
  const subscriber = getSubscriber(readToken(req));
  return {
    active: Boolean(subscriber && subscriber.status === "active"),
    plan: subscriber?.plan || null,
    provider: subscriber?.provider || null,
    mode: billingMode(),
  };
}

export async function createStripeCheckout(planId) {
  const plan = PLANS[planId];
  if (!plan) {
    const err = new Error("Choose a monthly or annual plan.");
    err.status = 400;
    throw err;
  }
  const price = {
    plan: plan.id,
    amountCents: plan.amountCents,
    currency: plan.currency,
    interval: plan.interval,
    priceLabel: plan.priceLabel,
    stripePriceId: process.env[plan.stripePriceEnv] || null,
  };
  if (!process.env.STRIPE_SECRET_KEY) {
    const err = new Error("Stripe is not connected yet. Use demo membership in preview.");
    err.status = 503;
    err.price = price;
    throw err;
  }
  const err = new Error(
    `Stripe checkout is configured for ${plan.priceLabel} (${plan.amountCents} ${plan.currency} cents per ${plan.interval}), but live billing is not enabled in this preview.`,
  );
  err.status = 501;
  err.price = price;
  throw err;
}
