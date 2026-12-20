export const OWNER_EMAIL = "lightfootchapman@gmail.com";

export type OwnerCandidate = {
  email?: string | null;
  provider?: string | null;
  sub?: string | null;
  preview?: boolean | null;
};

export function isOwnerEmail(email?: string | null) {
  return String(email || "").trim().toLowerCase() === OWNER_EMAIL;
}

function hasStableSubject(user?: OwnerCandidate | null) {
  const sub = String(user?.sub || "").trim();
  return Boolean(sub && !sub.startsWith("email:") && !sub.startsWith("demo:"));
}

export function isGoogleAccount(user?: OwnerCandidate | null) {
  const email = String(user?.email || "").trim();
  return Boolean(
    user &&
      user.provider === "google" &&
      user.preview !== true &&
      hasStableSubject(user) &&
      email.includes("@"),
  );
}

export function isAppleAccount(user?: OwnerCandidate | null) {
  return Boolean(user && user.provider === "apple" && user.preview !== true && hasStableSubject(user));
}

export function isSignedInAccount(user?: OwnerCandidate | null) {
  return isGoogleAccount(user) || isAppleAccount(user);
}

export function isOwnerAccount(user?: OwnerCandidate | null) {
  return isSignedInAccount(user) && isOwnerEmail(user?.email);
}
