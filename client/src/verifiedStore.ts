export type VerificationRequest = {
  id: string;
  placeId: string;
  placeName: string;
  city?: string;
  region?: string;
  requestedBy: string;
  requestedEmail?: string;
  note?: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
};

const VERIFIED_KEY = "rfv-owner-verified";
const REQUESTS_KEY = "rfv-verification-requests";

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

export function loadVerificationRequests(): VerificationRequest[] {
  try {
    const raw = JSON.parse(localStorage.getItem(REQUESTS_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((row) => row && row.id && row.placeId) : [];
  } catch {
    return [];
  }
}

export function saveVerificationRequests(requests: VerificationRequest[]) {
  localStorage.setItem(REQUESTS_KEY, JSON.stringify(requests));
}

export function pendingPlaceIds(requests = loadVerificationRequests()) {
  return requests.filter((request) => request.status === "pending").map((request) => request.placeId);
}

export function markVerified<T extends { id: string; rfvVerified?: boolean; verificationStatus?: string }>(
  place: T,
  ids: Set<string>,
  pendingIds: Set<string> = new Set(),
): T {
  const rfvVerified = Boolean(place.rfvVerified) || ids.has(place.id);
  const verificationStatus = rfvVerified
    ? "verified"
    : pendingIds.has(place.id) || place.verificationStatus === "pending"
      ? "pending"
      : place.verificationStatus;
  if (Boolean(place.rfvVerified) === rfvVerified && place.verificationStatus === verificationStatus) return place;
  return { ...place, rfvVerified, verificationStatus };
}

export function setLocalPlaceVerified(placeId: string, verified: boolean) {
  const ids = new Set(loadVerifiedIds());
  if (verified) ids.add(placeId);
  else ids.delete(placeId);
  saveVerifiedIds([...ids]);
  if (verified) {
    saveVerificationRequests(
      loadVerificationRequests().map((request) =>
        request.placeId === placeId && request.status === "pending" ? { ...request, status: "approved" } : request,
      ),
    );
  }
  return [...ids];
}

export function addLocalVerificationRequest(input: {
  placeId: string;
  placeName: string;
  city?: string;
  region?: string;
  requestedBy: string;
  requestedEmail?: string;
  note?: string;
}) {
  const requests = loadVerificationRequests();
  const existing = requests.find((request) => request.placeId === input.placeId && request.status === "pending");
  if (existing) return existing;
  const request: VerificationRequest = {
    id: `verify-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    placeId: input.placeId,
    placeName: input.placeName,
    city: input.city || "",
    region: input.region || "",
    requestedBy: input.requestedBy || "RFV Member",
    requestedEmail: input.requestedEmail || "",
    note: input.note || "",
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  saveVerificationRequests([request, ...requests]);
  return request;
}

export function resolveLocalVerificationRequest(requestId: string, status: "approved" | "rejected") {
  const requests = loadVerificationRequests();
  const current = requests.find((request) => request.id === requestId);
  if (!current) return null;
  const next = requests.map((request) => (request.id === requestId ? { ...request, status } : request));
  saveVerificationRequests(next);
  if (status === "approved") setLocalPlaceVerified(current.placeId, true);
  return { ...current, status };
}

export function mergeVerificationState(input: { verifiedIds?: string[]; requests?: VerificationRequest[] }) {
  const verified = new Set([...loadVerifiedIds(), ...(input.verifiedIds || [])]);
  saveVerifiedIds([...verified]);
  const byId = new Map(loadVerificationRequests().map((request) => [request.id, request]));
  for (const request of input.requests || []) byId.set(request.id, request);
  saveVerificationRequests([...byId.values()]);
  return {
    verifiedIds: [...verified],
    requests: [...byId.values()],
  };
}
