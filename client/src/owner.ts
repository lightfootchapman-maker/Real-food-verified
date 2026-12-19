export const OWNER_EMAIL = "lightfootchapman@gmail.com";

export function isOwnerEmail(email?: string | null) {
  return String(email || "").trim().toLowerCase() === OWNER_EMAIL;
}
