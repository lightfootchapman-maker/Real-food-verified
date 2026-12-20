export type CategoryId =
  | "all"
  | "organic"
  | "seed_oil_free"
  | "maybe"
  | "raw_dairy"
  | "farm"
  | "organic_grocery"
  | "farmers_market"
  | "bakery"
  | "refined_sugar_free"
  | "grass_fed_meat"
  | "grass_fed_beef"
  | "pork"
  | "chicken"
  | "corn_soy_free"
  | "game_meat"
  | "multi_category"
  | "rfv_verified";

export type PlaceCategory = Exclude<CategoryId, "all" | "rfv_verified">;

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
  source: "curated" | "community" | "osm" | "us-verified" | string;
  createdAt?: string;
  distanceKm?: number;
  verificationTags?: string[];
  verificationNote?: string;
  brand?: string;
  venueType?: string;
  zip?: string;
  cookingOils?: string;
  organicStatus?: string;
  organicDetails?: string;
  seedOilFreeLevel?: string;
  refinedSugarFree?: string;
  sourceUrl?: string;
  sourceLabel?: string;
  lastVerified?: string;
  phone?: string;
  productsDetail?: string;
  fulfillment?: string;
  cornSoyFreeEggs?: boolean;
  gameMeatStandards?: string;
  rfvVerified?: boolean;
  verificationStatus?: "pending" | "verified" | "rejected" | "";
  photoUrl?: string;
  communityReported?: boolean;
};

export type MapPlace = Pick<
  Place,
  | "id"
  | "name"
  | "categories"
  | "lat"
  | "lon"
  | "city"
  | "region"
  | "country"
  | "featured"
  | "source"
  | "seedOilFreeLevel"
  | "organicStatus"
  | "venueType"
  | "refinedSugarFree"
  | "distanceKm"
  | "verificationTags"
  | "rfvVerified"
  | "verificationStatus"
  | "address"
  | "lastVerified"
  | "createdAt"
  | "website"
  | "cookingOils"
  | "cornSoyFreeEggs"
  | "photoUrl"
  | "communityReported"
>;

export type PlaceCounts = Record<CategoryId, number> & {
  restaurant?: number;
  ranch?: number;
  grocery?: number;
  market?: number;
  raw_milk?: number;
  grass_fed?: number;
  pasture_raised?: number;
  certified_organic?: number;
  standard_seed_oil_free?: number;
  standard_corn_soy_free?: number;
  standard_sugar_free?: number;
};

export type MapBounds = {
  north: number;
  south: number;
  east: number;
  west: number;
};

export type Comment = {
  id: string;
  placeId: string;
  author: string;
  body: string;
  createdAt: string;
  userId?: string;
  avatarUrl?: string;
};

export type AccountUser = {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  provider: string;
  preview: boolean;
  sub: string;
  appleUserId?: string;
};

export const VERIFY_OPTIONS = [
  { id: "asked_staff", label: "Asked staff / chef" },
  { id: "confirmed_owner", label: "Confirmed with owner" },
  { id: "checked_menu", label: "Checked menu & ingredients" },
  { id: "saw_kitchen", label: "Saw kitchen / cooking oils" },
  { id: "visited_farm_market", label: "Visited farm / market" },
] as const;

export type ViewMode = "split" | "map" | "feed";
export type AppTab = "discover" | "map" | "scan" | "saved" | "profile";
export type RadiusMiles = 5 | 10 | 25 | 50 | 100 | 250 | "nationwide";
export type SortMode = "nearest" | "featured" | "az";

export type GeoHit = {
  label: string;
  lat: number;
  lon: number;
  city: string;
  region: string;
  country: string;
};
