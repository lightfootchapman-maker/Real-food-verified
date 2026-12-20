import { Capacitor, registerPlugin } from "@capacitor/core";

export const PLUS_MONTHLY_ID = "com.realfoodverified.plus.monthly";
export const PLUS_YEARLY_ID = "com.realfoodverified.plus.yearly";
export const PRIVACY_URL = "https://lightfootchapman-maker.github.io/Real-food-verified/privacy.html";
export const TERMS_URL = "https://lightfootchapman-maker.github.io/Real-food-verified/terms.html";
export const SUPPORT_URL = "https://lightfootchapman-maker.github.io/Real-food-verified/support.html";
export const APPLE_SUBSCRIPTIONS_URL = "https://apps.apple.com/account/subscriptions";

export const APPLE_RENEWAL_DISCLOSURE =
  "3-day free trial, then $3.99/month or $25/year. Payment will be charged to your Apple Account at confirmation of purchase (after the 3-day free trial). Subscription automatically renews unless canceled at least 24 hours before the end of the current period. Manage or cancel anytime in iOS Settings > Apple Account > Subscriptions.";

export type StoreProduct = {
  productId: string;
  displayName: string;
  description: string;
  displayPrice: string;
  introductoryOffer?: {
    paymentMode: string;
    periodUnit: string;
    periodValue: number;
    periodCount: number;
    displayPrice: string;
  } | null;
};

export type EntitlementStatus = {
  active: boolean;
  productId?: string;
  plan?: string;
  expirationDate?: string;
  isTrial?: boolean;
  cancelled?: boolean;
  pending?: boolean;
};

type StoreKitPlugin = {
  getProducts: () => Promise<{ products: StoreProduct[] }>;
  purchase: (options: { productId: string }) => Promise<EntitlementStatus>;
  restorePurchases: () => Promise<EntitlementStatus>;
  getEntitlementStatus: () => Promise<EntitlementStatus>;
};

const StoreKit = registerPlugin<StoreKitPlugin>("StoreKit");
const SUB_KEY = "rfv-offline-subscription";
const TOKEN_KEY = "real-food-verified-token";

export function isNativeIOS() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";
}

export function productIdForPlan(plan: "monthly" | "annual") {
  return plan === "annual" ? PLUS_YEARLY_ID : PLUS_MONTHLY_ID;
}

export async function getPlusProducts() {
  if (!isNativeIOS()) return [];
  const result = await StoreKit.getProducts();
  return result.products || [];
}

export async function purchasePlus(productId: string) {
  return StoreKit.purchase({ productId });
}

export async function restorePlusPurchases() {
  return StoreKit.restorePurchases();
}

export async function getPlusEntitlementStatus() {
  if (!isNativeIOS()) return { active: false } satisfies EntitlementStatus;
  return StoreKit.getEntitlementStatus();
}

export function applyPlusEntitlement(status: EntitlementStatus) {
  if (status.active && (status.plan === "monthly" || status.plan === "annual")) {
    const trialEndsAt = status.isTrial
      ? status.expirationDate || new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
      : null;
    const sub = {
      token: `storekit-${status.productId || status.plan}`,
      plan: status.plan,
      status: status.isTrial ? "trialing" : "active",
      provider: "apple",
      trialEndsAt,
    };
    localStorage.setItem(SUB_KEY, JSON.stringify(sub));
    localStorage.setItem(TOKEN_KEY, sub.token);
    return sub;
  }

  try {
    const raw = localStorage.getItem(SUB_KEY);
    const current = raw ? (JSON.parse(raw) as { provider?: string }) : null;
    if (current?.provider === "apple") localStorage.removeItem(SUB_KEY);
  } catch {
    localStorage.removeItem(SUB_KEY);
  }
  if (String(localStorage.getItem(TOKEN_KEY) || "").startsWith("storekit-")) {
    localStorage.removeItem(TOKEN_KEY);
  }
  return null;
}

export async function syncNativePlusEntitlement() {
  if (!isNativeIOS()) return null;
  try {
    const status = await getPlusEntitlementStatus();
    return applyPlusEntitlement(status);
  } catch {
    return null;
  }
}
