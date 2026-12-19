export type CategoryId =
  | "all"
  | "organic"
  | "seed_oil_free"
  | "raw_dairy"
  | "organic_grocery"
  | "farmers_market";

export type PlaceCategory = Exclude<CategoryId, "all">;

export type Place = {
  id: string;
  name: string;
  categories: PlaceCategory[];
  lat: number;
  lon: number;
  address: string;
  city: string;
  region: string;
  country: string;
  highlights: string[];
  website: string;
  notes: string;
  marketDays: string;
  featured: boolean;
  source: "curated" | "community" | "osm" | string;
  createdAt?: string;
  distanceKm?: number;
  verificationTags?: string[];
  verificationNote?: string;
};

export type Comment = {
  id: string;
  placeId: string;
  author: string;
  body: string;
  createdAt: string;
};

export const VERIFY_OPTIONS = [
  { id: "asked_staff", label: "Asked staff / chef" },
  { id: "confirmed_owner", label: "Confirmed with owner" },
  { id: "checked_menu", label: "Checked menu & ingredients" },
  { id: "saw_kitchen", label: "Saw kitchen / cooking oils" },
  { id: "visited_farm_market", label: "Visited farm / market" },
] as const;

export type ViewMode = "split" | "map" | "feed";
export type SortMode = "nearest" | "featured" | "az";

export type GeoHit = {
  label: string;
  lat: number;
  lon: number;
  city: string;
  region: string;
  country: string;
};
