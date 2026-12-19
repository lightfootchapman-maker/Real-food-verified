export const OWNER_EMAIL = "lightfootchapman@gmail.com";

export function isOwnerEmail(email) {
  return String(email || "").trim().toLowerCase() === OWNER_EMAIL;
}
