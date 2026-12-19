import type { Place } from "./types";

export type EvidenceLevel = "Business Confirmed" | "Community Reported" | "Public Directory / Unverified";

export function evidenceLevel(place: Pick<Place, "source" | "verificationTags">): EvidenceLevel {
  const tags = place.verificationTags || [];
  if (tags.includes("confirmed_owner") || tags.includes("asked_staff")) return "Business Confirmed";
  if (place.source === "community") return "Community Reported";
  return "Public Directory / Unverified";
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
