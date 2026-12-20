import type { Place } from "./types";

export type EvidenceLevel = "RFV Verified" | "Business Confirmed" | "Community Reported" | "Public Directory" | "Unverified";

export type VerificationPlace = Pick<Place, "source" | "verificationTags" | "rfvVerified" | "lastVerified" | "createdAt" | "seedOilFreeLevel" | "organicStatus" | "refinedSugarFree" | "categories" | "cornSoyFreeEggs" | "cookingOils" | "communityReported">;

export function evidenceLevel(place: Pick<Place, "source" | "verificationTags" | "rfvVerified" | "communityReported" | "seedOilFreeLevel">): EvidenceLevel {
  if (place.rfvVerified) return "RFV Verified";
  const tags = place.verificationTags || [];
  if (tags.includes("confirmed_owner") || tags.includes("asked_staff")) return "Business Confirmed";
  if (place.communityReported || place.source === "community" || place.seedOilFreeLevel === "Unverified (Community Reported)") return "Community Reported";
  if (place.source === "curated" || place.source === "us-verified" || place.source === "us-farm" || place.source === "us-grocer" || place.source === "osm") {
    return "Public Directory";
  }
  return "Unverified";
}

export function isGenuinelyVerified(place: Pick<Place, "source" | "verificationTags" | "rfvVerified" | "communityReported" | "seedOilFreeLevel">) {
  const level = evidenceLevel(place);
  return level === "RFV Verified" || level === "Business Confirmed";
}

export function verificationPill(place: Pick<Place, "source" | "verificationTags" | "rfvVerified" | "verificationStatus" | "communityReported" | "seedOilFreeLevel">) {
  if (place.verificationStatus === "pending" && !place.rfvVerified) return "Pending Review";
  const level = evidenceLevel(place);
  if (place.communityReported || place.seedOilFreeLevel === "Unverified (Community Reported)") return "Community Reported · Unverified";
  if (level === "Public Directory") return "Public Directory";
  if (level === "Unverified") return "Unverified";
  return level;
}

export function verificationMethod(place: Pick<Place, "source" | "verificationTags" | "rfvVerified" | "communityReported" | "seedOilFreeLevel">) {
  const level = evidenceLevel(place);
  if (level === "RFV Verified") return "Directly confirmed by Real Food Verified";
  if (level === "Business Confirmed") return "Business owner or manager provided info directly";
  if (place.communityReported || place.seedOilFreeLevel === "Unverified (Community Reported)") {
    return "Community Reported · Unverified. Awaiting independent verification.";
  }
  if (level === "Community Reported") return "Submitted by app users, awaiting independent verification";
  if (level === "Public Directory") return "Public directory info, awaiting RFV verification";
  return "Not yet independently confirmed";
}

export function confirmedClaims(place: VerificationPlace) {
  if (!isGenuinelyVerified(place)) return [] as string[];
  const claims: string[] = [];
  if (place.seedOilFreeLevel === "Certified 100% Seed Oil Free" || place.seedOilFreeLevel === "100% Seed Oil Free" || place.categories.includes("seed_oil_free")) {
    claims.push(place.seedOilFreeLevel === "Certified 100% Seed Oil Free" ? "Certified 100% seed oil free" : "Seed oil free");
  }
  if (place.organicStatus && place.organicStatus !== "Not Specified") claims.push(place.organicStatus);
  else if (place.categories.includes("organic")) claims.push("Organic");
  if (place.categories.includes("raw_dairy")) claims.push("Raw dairy");
  if (place.categories.includes("grass_fed_beef") || place.categories.includes("grass_fed_meat")) claims.push("Grass-fed beef");
  if (place.cornSoyFreeEggs || place.categories.includes("chicken")) claims.push("Pasture-raised eggs");
  if (place.categories.includes("corn_soy_free")) claims.push("Corn & soy free");
  if (place.refinedSugarFree === "Yes" || place.categories.includes("refined_sugar_free")) claims.push("Refined sugar free");
  if (place.cookingOils) claims.push(`Cooking oils: ${place.cookingOils}`);
  return claims;
}

export function evidenceSource(place: Pick<Place, "source" | "sourceLabel" | "sourceUrl">) {
  if (place.sourceLabel) return place.sourceLabel;
  if (place.sourceUrl) return place.sourceUrl;
  if (place.source === "community") return "Community submission";
  if (place.source === "osm") return "OpenStreetMap public directory";
  if (place.source === "us-farm") return "Public farm directory";
  if (place.source === "us-grocer") return "Public grocery directory";
  if (place.source === "us-verified") return "Public restaurant directory";
  if (place.source === "curated") return "Real Food Verified listing";
  return "Public directory";
}

export function formatEvidenceDate(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function lastCheckedDate(place: Pick<Place, "lastVerified" | "createdAt">) {
  return formatEvidenceDate(place.lastVerified) || formatEvidenceDate(place.createdAt) || "Not recorded";
}
