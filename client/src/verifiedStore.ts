const VERIFIED_KEY = "rfv-owner-verified";

export function loadVerifiedIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(VERIFIED_KEY) || "[]");
    return Array.isArray(raw) ? raw.map(String).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function saveVerifiedIds(ids: string[]) {
  localStorage.setItem(VERIFIED_KEY, JSON.stringify([...new Set(ids)]));
}

export function markVerified<T extends { id: string; rfvVerified?: boolean }>(place: T, ids: Set<string>): T {
  const rfvVerified = ids.has(place.id);
  if (Boolean(place.rfvVerified) === rfvVerified) return place;
  return { ...place, rfvVerified };
}
