import type { CategoryId, RadiusMiles } from "./types";

export const FILTER_STATE_KEY = "rfv-map-filters-v2";
const LEGACY_FILTER_KEYS = ["rfv-map-filters", "rfv-map-filters-v1", "real-food-verified-filters", "real-food-verified-map-filters"];

export type MapFilterState = {
  includeUnverified: boolean;
  radius: RadiusMiles;
  category: CategoryId;
  verificationFilter: "all" | "RFV Verified" | "Business Confirmed" | "Community Reported" | "Unverified";
};

export const DEFAULT_MAP_FILTERS: MapFilterState = {
  includeUnverified: true,
  radius: "nationwide",
  category: "all",
  verificationFilter: "all",
};

const RADIUS_VALUES = new Set<RadiusMiles>([5, 10, 25, 50, 100, 250, "nationwide"]);

function clearLegacyFilterState() {
  for (const key of LEGACY_FILTER_KEYS) localStorage.removeItem(key);
}

export function loadMapFilters(): MapFilterState {
  clearLegacyFilterState();
  try {
    const raw = JSON.parse(localStorage.getItem(FILTER_STATE_KEY) || "null") as Partial<MapFilterState> | null;
    if (!raw || typeof raw !== "object") return { ...DEFAULT_MAP_FILTERS };
    const radius = RADIUS_VALUES.has(raw.radius as RadiusMiles) ? (raw.radius as RadiusMiles) : "nationwide";
    return {
      includeUnverified: raw.includeUnverified !== false,
      radius,
      category: typeof raw.category === "string" ? (raw.category as CategoryId) : "all",
      verificationFilter:
        raw.verificationFilter === "RFV Verified" ||
        raw.verificationFilter === "Business Confirmed" ||
        raw.verificationFilter === "Community Reported" ||
        raw.verificationFilter === "Unverified"
          ? raw.verificationFilter
          : "all",
    };
  } catch {
    return { ...DEFAULT_MAP_FILTERS };
  }
}

export function saveMapFilters(state: MapFilterState) {
  localStorage.setItem(FILTER_STATE_KEY, JSON.stringify(state));
}

export function nextWiderRadius(radius: RadiusMiles): RadiusMiles {
  if (radius === "nationwide") return "nationwide";
  if (radius < 50) return 50;
  if (radius < 100) return 100;
  if (radius < 250) return 250;
  return "nationwide";
}
