export const OWNER_EMAIL = "lightfootchapman@gmail.com";

export function isOwnerEmail(email) {
  return String(email || "").trim().toLowerCase() === OWNER_EMAIL;
}

export function isGoogleUser(user) {
  const sub = String(user?.googleSub || user?.sub || "").trim();
  return Boolean(
    user &&
      user.provider === "google" &&
      sub &&
      !sub.startsWith("email:") &&
      !sub.startsWith("demo:") &&
      String(user.email || "").includes("@"),
  );
}

export function isOwnerAccount(user) {
  return isGoogleUser(user) && isOwnerEmail(user.email);
}
