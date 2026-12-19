import type { CategoryId, RadiusMiles } from "./types";
import type { FoodStandard, LocationType, VerificationTier } from "./placeMatch";

export const FILTER_STATE_KEY = "rfv-map-filters-v3";
const LEGACY_FILTER_KEYS = [
  "rfv-map-filters",
  "rfv-map-filters-v1",
  "rfv-map-filters-v2",
  "real-food-verified-filters",
  "real-food-verified-map-filters",
];

export type VerificationFilter = "all" | VerificationTier;

export type MapFilterState = {
  includeUnverified: boolean;
  radius: RadiusMiles;
  category: CategoryId;
  locationTypes: LocationType[];
  foodStandards: FoodStandard[];
  verificationFilter: VerificationFilter;
};

export const DEFAULT_MAP_FILTERS: MapFilterState = {
  includeUnverified: true,
  radius: "nationwide",
  category: "all",
  locationTypes: [],
  foodStandards: [],
  verificationFilter: "all",
};

const RADIUS_VALUES = new Set<RadiusMiles>([5, 10, 25, 50, 100, 250, "nationwide"]);
const LOCATION_VALUES = new Set<LocationType>(["restaurant", "farm", "ranch", "grocery", "market", "raw_milk"]);
const STANDARD_VALUES = new Set<FoodStandard>([
  "seed_oil_free",
  "organic",
  "grass_fed",
  "corn_soy_free",
  "pasture_raised",
  "refined_sugar_free",
]);
const VERIFICATION_VALUES = new Set<VerificationFilter>([
  "all",
  "RFV Verified",
  "Business Confirmed",
  "Community Reported",
  "Public Directory",
  "Unverified",
]);

function clearLegacyFilterState() {
  for (const key of LEGACY_FILTER_KEYS) localStorage.removeItem(key);
}

function asList<T extends string>(value: unknown, allowed: Set<T>): T[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is T => typeof item === "string" && allowed.has(item as T)))];
}

export function loadMapFilters(): MapFilterState {
  clearLegacyFilterState();
  try {
    const raw = JSON.parse(localStorage.getItem(FILTER_STATE_KEY) || "null") as Partial<MapFilterState> | null;
    if (!raw || typeof raw !== "object") return { ...DEFAULT_MAP_FILTERS, locationTypes: [], foodStandards: [] };
    const radius = RADIUS_VALUES.has(raw.radius as RadiusMiles) ? (raw.radius as RadiusMiles) : "nationwide";
    return {
      includeUnverified: raw.includeUnverified !== false,
      radius,
      category: typeof raw.category === "string" ? (raw.category as CategoryId) : "all",
      locationTypes: asList(raw.locationTypes, LOCATION_VALUES),
      foodStandards: asList(raw.foodStandards, STANDARD_VALUES),
      verificationFilter: VERIFICATION_VALUES.has(raw.verificationFilter as VerificationFilter)
        ? (raw.verificationFilter as VerificationFilter)
        : "all",
    };
  } catch {
    return { ...DEFAULT_MAP_FILTERS, locationTypes: [], foodStandards: [] };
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

export function activeFilterCount(state: MapFilterState) {
  let count = 0;
  if (state.category !== "all") count += 1;
  count += state.locationTypes.length;
  count += state.foodStandards.length;
  if (state.verificationFilter !== "all") count += 1;
  if (state.radius !== "nationwide") count += 1;
  if (!state.includeUnverified) count += 1;
  return count;
}

export function categoryToFilters(category: CategoryId): Pick<MapFilterState, "category" | "locationTypes" | "foodStandards"> {
  if (category === "all") return { category: "all", locationTypes: [], foodStandards: [] };
  if (category === "raw_dairy") return { category: "all", locationTypes: ["raw_milk"], foodStandards: [] };
  if (category === "farm") return { category: "all", locationTypes: ["farm"], foodStandards: [] };
  if (category === "organic_grocery") return { category: "all", locationTypes: ["grocery"], foodStandards: [] };
  if (category === "farmers_market") return { category: "all", locationTypes: ["market"], foodStandards: [] };
  if (category === "grass_fed_beef" || category === "grass_fed_meat") {
    return { category: "all", locationTypes: [], foodStandards: ["grass_fed"] };
  }
  if (category === "corn_soy_free") return { category: "all", locationTypes: [], foodStandards: ["corn_soy_free"] };
  if (category === "refined_sugar_free") return { category: "all", locationTypes: [], foodStandards: ["refined_sugar_free"] };
  return { category, locationTypes: [], foodStandards: [] };
}
