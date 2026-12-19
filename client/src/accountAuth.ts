export type LocalAccountUser = {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  provider: string;
  preview: boolean;
};

const USER_KEY = "rfv-offline-user";

type GoogleCredentialResponse = { credential?: string };

type GoogleAccounts = {
  id: {
    initialize: (config: {
      client_id: string;
      callback: (response: GoogleCredentialResponse) => void;
      auto_select?: boolean;
      cancel_on_tap_outside?: boolean;
      ux_mode?: "popup" | "redirect";
    }) => void;
    prompt: (listener?: (notification: { isNotDisplayed: () => boolean; isSkippedMoment: () => boolean }) => void) => void;
    renderButton: (parent: HTMLElement, options: Record<string, string>) => void;
  };
};

declare global {
  interface Window {
    google?: { accounts: GoogleAccounts };
    Capacitor?: { isNativePlatform?: () => boolean };
  }
}

export function googleClientId() {
  return String(import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
}

export function isNativeAppShell() {
  if (typeof window === "undefined") return false;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  if (window.location.protocol === "capacitor:") return true;
  return /Capacitor/i.test(navigator.userAgent || "");
}

export function canUseGoogleIdentity() {
  return Boolean(googleClientId()) && !isNativeAppShell();
}

export function readLocalAccount(): LocalAccountUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as LocalAccountUser) : null;
  } catch {
    return null;
  }
}

export function writeLocalAccount(user: LocalAccountUser | null) {
  if (!user) localStorage.removeItem(USER_KEY);
  else localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function accountFromEmail(email: string, name?: string): LocalAccountUser {
  const normalized = email.trim().toLowerCase();
  const display = String(name || "").trim() || normalized.split("@")[0] || "RFV Member";
  return {
    id: `email-${normalized}`,
    email: normalized,
    name: display,
    avatarUrl: "",
    provider: "email",
    preview: false,
  };
}

function decodeGoogleCredential(credential: string) {
  const payload = credential.split(".")[1];
  if (!payload) throw new Error("Google did not return an account profile.");
  const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const profile = JSON.parse(atob(padded)) as {
    sub?: string;
    email?: string;
    name?: string;
    picture?: string;
  };
  if (!profile.sub || !profile.email) throw new Error("Google did not return an account profile.");
  return {
    id: `google-${profile.sub}`,
    email: profile.email.trim().toLowerCase(),
    name: profile.name || profile.email,
    avatarUrl: profile.picture || "",
    provider: "google",
    preview: false,
  } satisfies LocalAccountUser;
}

function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  const existing = document.querySelector<HTMLScriptElement>("script[data-rfv-google]");
  if (existing) {
    return new Promise<void>((resolve, reject) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Google sign-in could not load.")), { once: true });
    });
  }
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.dataset.rfvGoogle = "true";
    const timer = window.setTimeout(() => reject(new Error("Google sign-in timed out. Continue with email instead.")), 8000);
    script.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("Google sign-in could not load. Continue with email instead."));
    };
    document.head.appendChild(script);
  });
}

export async function signInWithGoogleIdentity() {
  const clientId = googleClientId();
  if (!clientId) throw new Error("Google sign-in is not configured yet. Continue with the email on your Google account.");
  if (isNativeAppShell()) {
    throw new Error("Google sign-in cannot open inside the iPhone app. Continue with the email on your Google account.");
  }
  await loadGoogleScript();
  if (!window.google?.accounts?.id) throw new Error("Google sign-in is unavailable. Continue with email instead.");

  return new Promise<LocalAccountUser>((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error, user?: LocalAccountUser) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (error) reject(error);
      else if (user) resolve(user);
      else reject(new Error("Google sign-in was cancelled. Continue with email instead."));
    };
    const timer = window.setTimeout(() => {
      finish(new Error("Google sign-in timed out. Continue with the email on your Google account."));
    }, 20000);

    window.google!.accounts.id.initialize({
      client_id: clientId,
      auto_select: false,
      cancel_on_tap_outside: true,
      ux_mode: "popup",
      callback: (response) => {
        try {
          if (!response.credential) throw new Error("Google did not return a sign-in credential.");
          finish(undefined, decodeGoogleCredential(response.credential));
        } catch (err) {
          finish(err instanceof Error ? err : new Error("Google sign-in failed."));
        }
      },
    });
    window.google!.accounts.id.prompt((notification) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        finish(new Error("Google sign-in could not open. Continue with the email on your Google account."));
      }
    });
  });
}
