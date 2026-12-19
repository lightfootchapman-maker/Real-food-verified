import type { ScanResult, TrendingProduct } from "./api";
import type { FoodPreferences } from "./preferences";

const SEED_OIL = /\b(canola|soybean|soya|sunflower|safflower|cottonseed|grapeseed|grape seed|rice bran|peanut oil|vegetable oil|corn oil|maize oil)\b/i;
const REFINED_SUGAR = /\b(cane sugar|brown sugar|powdered sugar|confectioners'? sugar|high[- ]fructose|corn syrup|glucose syrup|dextrose|sucrose|invert sugar|refined sugar|sugar)\b/i;
const CORN_SOY = /\b(corn|maize|soy|soya|soybean)\b/i;

export type StandardsVerdict = {
  meets: boolean;
  title: "No conflicts detected in the provided ingredients." | "Does not meet your standards" | "Not enough information";
  reasons: string[];
  flaggedSugars: string[];
};

export type IngredientStatus = "matching" | "conflicting" | "unknown";

export type IngredientChip = {
  name: string;
  status: IngredientStatus;
};

export function classifyProvidedIngredients(result: ScanResult, prefs: FoodPreferences): IngredientChip[] {
  const text = String(result.ingredientsText || "").trim();
  if (!text) return [];
  return text
    .split(/[,;]+/)
    .map((part) => part.replace(/^\s*ingredients?\s*:/i, "").trim())
    .filter(Boolean)
    .map((name) => {
      const oilHit = prefs.avoidSeedOils && (result.matchedOils.some((oil) => name.toLowerCase().includes(oil.toLowerCase().replace(" oil", ""))) || SEED_OIL.test(name));
      const sugarHit = prefs.avoidSugar && REFINED_SUGAR.test(name);
      const cornSoyHit = prefs.cornSoyFree && CORN_SOY.test(name);
      if (oilHit || sugarHit || cornSoyHit) return { name, status: "conflicting" as const };
      if (result.classification === "Insufficient Information") return { name, status: "unknown" as const };
      return { name, status: "matching" as const };
    });
}

function productText(product: TrendingProduct) {
  return [product.name, product.brand, product.category, product.fatOil, product.sweetener, product.ingredients, product.notes]
    .filter(Boolean)
    .join(" ");
}

export function flaggedSugars(text: string) {
  const found = new Set<string>();
  const matches = String(text || "").match(new RegExp(REFINED_SUGAR.source, "ig")) || [];
  for (const match of matches) found.add(match);
  return [...found];
}

export function evaluateScan(result: ScanResult, prefs: FoodPreferences): StandardsVerdict {
  const reasons: string[] = [];
  const text = result.ingredientsText || "";
  const sugars = prefs.avoidSugar ? flaggedSugars(text) : [];
  if (!text.trim()) {
    return { meets: false, title: "Not enough information", reasons: ["No ingredient list was available for this check."], flaggedSugars: [] };
  }
  if (result.classification === "Insufficient Information") {
    return { meets: false, title: "Not enough information", reasons: ["The ingredient list is incomplete, so this product cannot be cleared."], flaggedSugars: [] };
  }
  if (prefs.avoidSeedOils && (result.matchedOils.length > 0 || result.classification === "Contains Listed Seed Oils")) {
    reasons.push(`Contains seed oils: ${result.matchedOils.join(", ") || "listed seed oils"}`);
  }
  if (prefs.avoidSugar && sugars.length) reasons.push(`Contains refined sugar: ${sugars.join(", ")}`);
  if (prefs.organic && result.organic === false) reasons.push("This product is not marked organic.");
  if (prefs.cornSoyFree && CORN_SOY.test(text)) reasons.push("Contains corn or soy ingredients.");
  if (reasons.length) return { meets: false, title: "Does not meet your standards", reasons, flaggedSugars: sugars };
  return {
    meets: true,
    title: "No conflicts detected in the provided ingredients.",
    reasons: ["Only the ingredients that were provided were checked. Missing ingredients were not assumed."],
    flaggedSugars: sugars,
  };
}

function productMeetsStandards(product: TrendingProduct, prefs: FoodPreferences) {
  const text = productText(product);
  if (prefs.avoidSeedOils && SEED_OIL.test(text)) return false;
  if (prefs.avoidSugar && REFINED_SUGAR.test(`${product.sweetener || ""} ${product.ingredients || ""}`)) return false;
  if (prefs.organic && product.organicStatus !== "USDA Organic" && product.organicStatus !== "Organic Ingredients") return false;
  if (prefs.cornSoyFree && CORN_SOY.test(text)) return false;
  return true;
}

function tokens(value: string) {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 2 && !["the", "and", "with", "from"].includes(token));
}

const KEYWORD_GROUPS = [
  ["chip", "chips", "crisp", "crisps", "tortilla", "snack"],
  ["mayo", "mayonnaise", "oil", "dressing", "aioli"],
  ["chocolate", "cocoa", "candy"],
  ["drink", "drinks", "lemonade", "soda", "water", "juice", "beverage"],
  ["cookie", "cookies", "biscuit"],
  ["bar", "bars", "protein"],
];

function groupScore(query: string, product: TrendingProduct) {
  const hay = `${query} ${product.category} ${product.name}`.toLowerCase();
  let score = 0;
  const expanded = /potato/.test(query) ? `${query} chip snack` : query;
  for (const group of KEYWORD_GROUPS) {
    const queryHit = group.some((word) => expanded.includes(word));
    const productHit = group.some((word) => hay.includes(word));
    if (queryHit && productHit) score += 4;
  }
  return score;
}

export function recommendAlternatives(result: ScanResult, products: TrendingProduct[], prefs: FoodPreferences, limit = 4) {
  const query = `${result.productName || ""} ${result.brand || ""} ${result.ingredientsText || ""}`.toLowerCase();
  const queryTokens = new Set(tokens(query));
  return products
    .filter((product) => productMeetsStandards(product, prefs))
    .map((product) => {
      const hay = productText(product).toLowerCase();
      let score = groupScore(query, product);
      for (const token of tokens(hay)) {
        if (queryTokens.has(token)) score += 1;
      }
      if (product.rank) score += Math.max(0, 6 - Math.min(product.rank, 6) / 2);
      return { product, score };
    })
    .sort((a, b) => b.score - a.score || (a.product.rank || 999) - (b.product.rank || 999))
    .slice(0, Math.max(2, Math.min(limit, 4)))
    .map((item) => item.product);
}
