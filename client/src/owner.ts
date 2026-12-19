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

export function isGoogleAccount(user?: OwnerCandidate | null) {
  const sub = String(user?.sub || "").trim();
  const email = String(user?.email || "").trim();
  return Boolean(
    user &&
      user.provider === "google" &&
      user.preview !== true &&
      sub &&
      !sub.startsWith("email:") &&
      !sub.startsWith("demo:") &&
      email.includes("@"),
  );
}

export function isOwnerAccount(user?: OwnerCandidate | null) {
  return isGoogleAccount(user) && isOwnerEmail(user?.email);
}
