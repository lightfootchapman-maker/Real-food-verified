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
  onboarded: boolean;
};

export const PREF_KEY = "real-food-verified-preferences";

export const PREF_OPTIONS: { key: keyof Omit<FoodPreferences, "onboarded">; label: string }[] = [
  { key: "avoidSeedOils", label: "Avoid seed oils" },
  { key: "organic", label: "Prioritize organic ingredients" },
  { key: "grassFedBeef", label: "Find grass-fed and grass-finished beef" },
  { key: "rawMilk", label: "Find raw milk" },
  { key: "chicken", label: "Find corn- and soy-free chicken" },
  { key: "pork", label: "Find corn- and soy-free pork" },
  { key: "eggs", label: "Find pasture-raised eggs" },
  { key: "localFarms", label: "Support local farms" },
  { key: "regenerative", label: "Prioritize regenerative agriculture" },
  { key: "avoidSugar", label: "Avoid refined sugar" },
];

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
