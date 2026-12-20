import { Capacitor, registerPlugin } from "@capacitor/core";

import { isGoogleAccount, isSignedInAccount } from "./owner";

export type LocalAccountUser = {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  provider: "google" | "apple";
  preview: false;
  sub: string;
  appleUserId?: string;
};

export const WEB_GOOGLE_CLIENT_ID = "817945514411-amu24rio29aqo4oop2dm4op3le4d16m5.apps.googleusercontent.com";

const USER_KEY = "rfv-offline-user";

type GoogleCredentialResponse = { credential?: string };
type GoogleTokenResponse = { access_token?: string; id_token?: string; error?: string };

type GoogleAccounts = {
  id: {
    disableAutoSelect?: () => void;
    initialize: (config: {
      client_id: string;
      callback: (response: GoogleCredentialResponse) => void;
      auto_select?: boolean;
      cancel_on_tap_outside?: boolean;
      ux_mode?: "popup" | "redirect";
      use_fedcm_for_prompt?: boolean;
    }) => void;
    renderButton: (parent: HTMLElement, options: Record<string, string | number | boolean>) => void;
  };
  oauth2: {
    initTokenClient: (config: {
      client_id: string;
      scope: string;
      callback: (response: GoogleTokenResponse) => void;
      error_callback?: (error: { type?: string; message?: string }) => void;
    }) => { requestAccessToken: (override?: { prompt?: string }) => void };
  };
};

type GoogleOAuthPlugin = {
  signIn: () => Promise<{ email: string; name?: string; picture?: string; sub: string }>;
};

type AppleSignInPlugin = {
  signIn: () => Promise<{ identityToken: string; userId: string; email?: string; fullName?: string }>;
};

const GoogleOAuth = registerPlugin<GoogleOAuthPlugin>("GoogleOAuth");
const AppleSignIn = registerPlugin<AppleSignInPlugin>("AppleSignIn");
const APPLE_PROFILE_PREFIX = "rfv-apple-profile:";

declare global {
  interface Window {
    google?: { accounts: GoogleAccounts };
  }
}

export function googleClientId() {
  return String(import.meta.env.VITE_GOOGLE_CLIENT_ID || WEB_GOOGLE_CLIENT_ID).trim();
}

export function isNativeAppShell() {
  if (typeof window === "undefined") return false;
  if (Capacitor.isNativePlatform()) return true;
  if (window.location.protocol === "capacitor:") return true;
  return /Capacitor/i.test(navigator.userAgent || "");
}

export function canUseGoogleSignIn() {
  return isNativeAppShell() || Boolean(googleClientId());
}

export function canUseAppleSignIn() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";
}

export function readLocalAccount(): LocalAccountUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw) as LocalAccountUser;
    if (!isSignedInAccount(user)) {
      localStorage.removeItem(USER_KEY);
      return null;
    }
    return user;
  } catch {
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

export function writeLocalAccount(user: LocalAccountUser | null) {
  if (!user || !isSignedInAccount(user)) {
    localStorage.removeItem(USER_KEY);
    return;
  }
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearLegacyAccount() {
  readLocalAccount();
}

function decodeJwtPayload(token: string) {
  const payload = token.split(".")[1];
  if (!payload) throw new Error("Google did not return an account profile.");
  const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
}

export function accountFromGoogleProfile(profile: {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}) {
  if (!profile.sub || !profile.email) throw new Error("Google did not return an account profile.");
  if (profile.email_verified === false) throw new Error("Google did not verify this email address.");
  const user = {
    id: `google-${profile.sub}`,
    email: profile.email.trim().toLowerCase(),
    name: profile.name || profile.email,
    avatarUrl: profile.picture || "",
    provider: "google" as const,
    preview: false as const,
    sub: profile.sub,
  } satisfies LocalAccountUser;
  if (!isGoogleAccount(user)) throw new Error("Google did not return an account profile.");
  return user;
}

export function accountFromGoogleCredential(credential: string) {
  return accountFromGoogleProfile(decodeJwtPayload(credential));
}

let googleScriptPromise: Promise<void> | null = null;

export function loadGoogleScript() {
  if (typeof window === "undefined") return Promise.reject(new Error("Google sign-in is unavailable."));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;
  googleScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-rfv-google]");
    const script = existing || document.createElement("script");
    const timer = window.setTimeout(() => {
      googleScriptPromise = null;
      reject(new Error("Google sign-in timed out. Try again."));
    }, 8000);
    const succeed = () => {
      window.clearTimeout(timer);
      resolve();
    };
    const fail = () => {
      window.clearTimeout(timer);
      googleScriptPromise = null;
      reject(new Error("Google sign-in could not load. Try again."));
    };
    script.addEventListener("load", succeed, { once: true });
    script.addEventListener("error", fail, { once: true });
    if (!existing) {
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.rfvGoogle = "true";
      document.head.appendChild(script);
    }
  });
  return googleScriptPromise;
}

async function profileFromAccessToken(accessToken: string) {
  const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const profile = (await response.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  if (!response.ok) throw new Error("Google did not return an account profile.");
  return accountFromGoogleProfile(profile);
}

export async function renderGoogleButton(parent: HTMLElement, onUser: (user: LocalAccountUser) => void, onError: (message: string) => void) {
  if (isNativeAppShell()) return false;
  await loadGoogleScript();
  if (!window.google?.accounts?.id) return false;
  parent.replaceChildren();
  window.google.accounts.id.initialize({
    client_id: googleClientId(),
    auto_select: false,
    cancel_on_tap_outside: true,
    ux_mode: "popup",
    callback: (response) => {
      try {
        if (!response.credential) throw new Error("Google did not return a sign-in credential.");
        onUser(accountFromGoogleCredential(response.credential));
      } catch (err) {
        onError(err instanceof Error ? err.message : "Google sign-in failed.");
      }
    },
  });
  const host = parent.closest(".signin-modal");
  const hostWidth = host instanceof HTMLElement ? host.clientWidth - 36 : parent.clientWidth;
  window.google.accounts.id.renderButton(parent, {
    type: "standard",
    theme: "outline",
    size: "large",
    text: "signin_with",
    shape: "pill",
    width: Math.min(400, Math.max(240, Math.floor(hostWidth || parent.clientWidth || 320))),
  });
  return parent.childElementCount > 0;
}

export async function signInWithGoogle() {
  if (isNativeAppShell()) {
    const profile = await GoogleOAuth.signIn();
    return accountFromGoogleProfile(profile);
  }

  if (!window.google?.accounts?.oauth2) await loadGoogleScript();
  if (!window.google?.accounts?.oauth2) throw new Error("Google sign-in is unavailable. Try again.");

  return new Promise<LocalAccountUser>((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error, user?: LocalAccountUser) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (error) reject(error);
      else if (user) resolve(user);
      else reject(new Error("Google sign-in was cancelled."));
    };
    const timer = window.setTimeout(() => {
      finish(new Error("Google sign-in timed out. Try again."));
    }, 120000);

    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: googleClientId(),
      scope: "openid email profile",
      callback: (response) => {
        void (async () => {
          try {
            if (response.error) throw new Error("Google sign-in was cancelled.");
            if (response.id_token) {
              finish(undefined, accountFromGoogleCredential(response.id_token));
              return;
            }
            if (!response.access_token) throw new Error("Google did not return a sign-in token.");
            finish(undefined, await profileFromAccessToken(response.access_token));
          } catch (err) {
            finish(err instanceof Error ? err : new Error("Google sign-in failed."));
          }
        })();
      },
      error_callback: (error) => {
        finish(new Error(error.message || "Google sign-in could not open. Try again."));
      },
    });
    client.requestAccessToken({ prompt: "select_account" });
  });
}

type AppleProfileCache = {
  email: string;
  fullName: string;
};

function readAppleProfile(userId: string): AppleProfileCache | null {
  try {
    const raw = localStorage.getItem(`${APPLE_PROFILE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppleProfileCache;
    return {
      email: String(parsed.email || "").trim().toLowerCase(),
      fullName: String(parsed.fullName || "").trim(),
    };
  } catch {
    return null;
  }
}

function writeAppleProfile(userId: string, profile: AppleProfileCache) {
  localStorage.setItem(`${APPLE_PROFILE_PREFIX}${userId}`, JSON.stringify(profile));
}

export function clearAppleProfile(userId: string) {
  if (!userId) return;
  localStorage.removeItem(`${APPLE_PROFILE_PREFIX}${userId}`);
}

export function revokeGoogleSession() {
  try {
    window.google?.accounts?.id?.disableAutoSelect?.();
  } catch {
    // Sign-out still clears the local Real Food Verified session.
  }
}

export function accountFromAppleCredential(result: {
  identityToken?: string;
  userId?: string;
  email?: string;
  fullName?: string;
}) {
  const userId = String(result.userId || "").trim();
  const identityToken = String(result.identityToken || "").trim();
  if (!userId || !identityToken) throw new Error("Apple did not return a sign-in credential.");

  const cached = readAppleProfile(userId);
  const email = String(result.email || cached?.email || "").trim().toLowerCase();
  const fullName = String(result.fullName || cached?.fullName || "").trim();
  writeAppleProfile(userId, { email, fullName });

  const user = {
    id: `apple-${userId}`,
    email,
    name: fullName || email || "Apple user",
    avatarUrl: "",
    provider: "apple" as const,
    preview: false as const,
    sub: userId,
    appleUserId: userId,
  } satisfies LocalAccountUser;
  if (!isSignedInAccount(user)) throw new Error("Apple did not return a sign-in credential.");
  return user;
}

export async function signInWithApple() {
  if (!canUseAppleSignIn()) throw new Error("Sign in with Apple is available in the iPhone app.");
  const result = await AppleSignIn.signIn();
  return accountFromAppleCredential(result);
}
