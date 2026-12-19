export type FoodPreferences = {
  avoidSeedOils: boolean;
  organic: boolean;
  grassFedBeef: boolean;
  rawMilk: boolean;
  chicken: boolean;
  pork: boolean;
  eggs: boolean;
  localFarms: boolean;
  regenerative: boolean;
  avoidSugar: boolean;
  cornSoyFree: boolean;
  onboarded: boolean;
};

export const PREF_KEY = "real-food-verified-preferences";

export const PREF_OPTIONS: { key: keyof Omit<FoodPreferences, "onboarded">; label: string }[] = [
  { key: "avoidSeedOils", label: "Seed oil free" },
  { key: "organic", label: "Organic" },
  { key: "rawMilk", label: "Raw dairy" },
  { key: "grassFedBeef", label: "Grass-fed & grass-finished beef" },
  { key: "eggs", label: "Pasture-raised eggs" },
  { key: "cornSoyFree", label: "Corn & soy free" },
  { key: "avoidSugar", label: "Refined sugar free" },
  { key: "chicken", label: "Find corn- and soy-free chicken" },
  { key: "pork", label: "Find corn- and soy-free pork" },
  { key: "localFarms", label: "Support local farms" },
  { key: "regenerative", label: "Prioritize regenerative agriculture" },
];

export const STANDARD_OPTIONS = PREF_OPTIONS.slice(0, 7);

export const DEFAULT_PREFERENCES: FoodPreferences = {
  avoidSeedOils: true,
  organic: false,
  grassFedBeef: false,
  rawMilk: false,
  chicken: false,
  pork: false,
  eggs: false,
  localFarms: false,
  regenerative: false,
  avoidSugar: false,
  cornSoyFree: false,
  onboarded: false,
};

export function loadPreferences(): FoodPreferences {
  try {
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(localStorage.getItem(PREF_KEY) || "{}") };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: FoodPreferences) {
  localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
}
