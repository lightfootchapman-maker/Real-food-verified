import crypto from "node:crypto";
import {
  createSubscriber,
  getSubscriber,
  getUserSubscription,
  isActiveSubscriber,
  isUserSubscribed,
  setSubscriberStatus,
  setUserSubscription,
  subscriptionIsActive,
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

export const TRIAL_PERIOD_DAYS = 3;

export function trialEndsAtFrom(start = new Date()) {
  return new Date(start.getTime() + TRIAL_PERIOD_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export function billingMode() {
  return process.env.STRIPE_SECRET_KEY ? "stripe" : "demo";
}

function settleTrial(sub, save) {
  if (!sub || sub.status !== "trialing" || !sub.trialEndsAt) return sub;
  if (Date.parse(sub.trialEndsAt) > Date.now()) return sub;
  return save({ ...sub, status: "active" });
}

export function billingConfig() {
  return {
    mode: billingMode(),
    stripeReady: Boolean(process.env.STRIPE_SECRET_KEY),
    trialPeriodDays: TRIAL_PERIOD_DAYS,
    plans: Object.values(PLANS).map((plan) => ({
      ...plan,
      trialPeriodDays: TRIAL_PERIOD_DAYS,
      stripePriceId: process.env[plan.stripePriceEnv] || null,
    })),
    note:
      billingMode() === "demo"
        ? "Preview mode: the 3-day free trial unlocks submissions instantly. Live payments can be connected later."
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
  const trialEndsAt = trialEndsAtFrom();
  if (user) {
    const subscription = setUserSubscription(user.id, {
      plan,
      status: "trialing",
      provider: "demo",
      trialEndsAt,
    });
    return {
      token: "",
      plan: subscription.plan,
      status: subscription.status,
      provider: subscription.provider,
      trialEndsAt: subscription.trialEndsAt,
    };
  }
  const token = `rfv_${crypto.randomBytes(18).toString("hex")}`;
  return createSubscriber({ token, plan, provider: "demo", status: "trialing", trialEndsAt });
}

export function cancelDemoSubscription(token, user) {
  if (user) {
    const current = getUserSubscription(user.id);
    if (!current) {
      const err = new Error("No membership found for this account.");
      err.status = 404;
      throw err;
    }
    return setUserSubscription(user.id, {
      plan: current.plan,
      status: "canceled",
      provider: current.provider,
      trialEndsAt: current.trialEndsAt,
    });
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
    const sub = settleTrial(getUserSubscription(user.id), (next) =>
      setUserSubscription(user.id, {
        plan: next.plan,
        status: next.status,
        provider: next.provider,
        trialEndsAt: next.trialEndsAt,
      }),
    );
    const trialing = Boolean(sub && sub.status === "trialing" && subscriptionIsActive(sub));
    return {
      active: subscriptionIsActive(sub),
      plan: sub?.plan || null,
      provider: sub?.provider || null,
      status: sub?.status || null,
      trialing,
      trialEndsAt: sub?.trialEndsAt || null,
      mode: billingMode(),
    };
  }
  const subscriber = settleTrial(getSubscriber(readToken(req)), (next) => setSubscriberStatus(next.token, next.status));
  const trialing = Boolean(subscriber && subscriber.status === "trialing" && subscriptionIsActive(subscriber));
  return {
    active: subscriptionIsActive(subscriber),
    plan: subscriber?.plan || null,
    provider: subscriber?.provider || null,
    status: subscriber?.status || null,
    trialing,
    trialEndsAt: subscriber?.trialEndsAt || null,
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
    trial_period_days: TRIAL_PERIOD_DAYS,
    subscription_data: { trial_period_days: TRIAL_PERIOD_DAYS },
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
