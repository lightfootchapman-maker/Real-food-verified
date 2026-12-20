import { formatDistance } from "./api";
import type { Place } from "./types";

const REGION_NAMES: Record<string, string> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
  DC: "District of Columbia",
};

export function regionName(region?: string) {
  const value = String(region || "").trim();
  if (!value) return "";
  return REGION_NAMES[value.toUpperCase()] || value;
}

export function cityLine(place: Pick<Place, "city" | "region" | "country" | "address">) {
  const city = String(place.city || "").trim();
  const region = String(place.region || "").trim();
  if (city && region) return `${city}, ${region}`;
  return [city, region, place.country].filter(Boolean).join(", ") || place.address || "Location not listed";
}

export function cityDistanceLine(place: Pick<Place, "city" | "region" | "country" | "address" | "distanceKm">) {
  const city = cityLine(place);
  if (place.distanceKm == null) return city;
  const miles = place.distanceKm * 0.621371;
  const distance = miles < 10 ? `${miles.toFixed(1)} miles away` : `${Math.round(miles)} miles away`;
  return `${city} · ${distance}`;
}

export function shortDistance(km?: number) {
  return formatDistance(km);
}

export function foodStandardsSummary(
  place: Pick<Place, "categories" | "seedOilFreeLevel" | "organicStatus" | "refinedSugarFree" | "cornSoyFreeEggs" | "source" | "verificationTags" | "rfvVerified" | "communityReported">,
) {
  const standards: string[] = [];
  const categories = Array.isArray(place.categories) ? place.categories : [];
  const unverified = !place.rfvVerified && !(place.verificationTags || []).some((tag) => tag === "confirmed_owner" || tag === "asked_staff") && place.source !== "community" && !place.communityReported;
  if (place.communityReported || place.seedOilFreeLevel === "Unverified (Community Reported)") standards.push("Community Reported · Unverified");
  else if (place.seedOilFreeLevel === "Maybe" || categories.includes("maybe")) standards.push("Unconfirmed seed oil status");
  else if (place.seedOilFreeLevel === "Unverified") standards.push("Seed oil status unconfirmed");
  else if (place.seedOilFreeLevel === "Certified 100% Seed Oil Free") standards.push(unverified ? "Listed as certified seed oil free" : "Certified 100% seed oil free");
  else if (place.seedOilFreeLevel === "100% Seed Oil Free" || categories.includes("seed_oil_free")) {
    standards.push(unverified ? "Listed as seed oil free" : "Seed oil free");
  }
  if (place.organicStatus && place.organicStatus !== "Not Specified") standards.push(place.organicStatus);
  else if (categories.includes("organic") || categories.includes("organic_grocery")) standards.push("Organic");
  if (categories.includes("raw_dairy")) standards.push("Raw milk");
  if (categories.includes("grass_fed_beef") || categories.includes("grass_fed_meat")) standards.push("Grass-fed beef");
  if (place.cornSoyFreeEggs) standards.push("Pasture-raised eggs");
  if (categories.includes("corn_soy_free")) standards.push("Corn & soy free");
  if (place.refinedSugarFree === "Yes" || categories.includes("refined_sugar_free")) standards.push("Refined sugar free");
  if (categories.includes("farmers_market")) standards.push("Farmers market");
  return standards.slice(0, 4).join(" · ") || "Food standards not listed yet";
}

export function directionsHref(place: Pick<Place, "name" | "address" | "lat" | "lon">) {
  const q = encodeURIComponent(`${place.name} ${place.address || `${place.lat},${place.lon}`}`);
  const apple = typeof navigator !== "undefined" && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
  if (apple) return `https://maps.apple.com/?daddr=${place.lat},${place.lon}&q=${q}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}&travelmode=driving&query=${q}`;
}
