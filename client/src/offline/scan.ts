const AVOIDED_OILS = [
  { label: "Canola oil", pattern: /\bcanola(?:\s+oil)?\b/i },
  { label: "Soybean oil", pattern: /\b(?:soybean|soya|soy)\s+oil\b/i },
  { label: "Sunflower oil", pattern: /\bsunflower(?:\s+oil)?\b/i },
  { label: "Safflower oil", pattern: /\bsafflower(?:\s+oil)?\b/i },
  { label: "Corn oil", pattern: /\b(?:corn|maize)\s+oil\b/i },
  { label: "Cottonseed oil", pattern: /\bcottonseed(?:\s+oil)?\b/i },
  { label: "Grapeseed oil", pattern: /\bgrape\s*seed(?:\s+oil)?\b/i },
  { label: "Rice bran oil", pattern: /\brice\s+bran(?:\s+oil)?\b/i },
  { label: "Peanut oil", pattern: /\bpeanut\s+oil\b/i },
  { label: "Vegetable oil blend", pattern: /\bvegetable\s+oils?\b/i },
];

export function classifyIngredients(ingredientsText: string) {
  const text = String(ingredientsText || "").trim();
  if (!text) {
    return { classification: "Insufficient Information" as const, matchedOils: [] as string[], ingredientsText: "" };
  }
  const matchedOils = AVOIDED_OILS.filter((oil) => oil.pattern.test(text)).map((oil) => oil.label);
  return {
    classification: (matchedOils.length ? "Contains Listed Seed Oils" : "Seed Oil-Free") as
      | "Seed Oil-Free"
      | "Contains Listed Seed Oils"
      | "Insufficient Information",
    matchedOils,
    ingredientsText: text,
  };
}

export function highlightIngredients(ingredientsText: string, matchedOils: string[]) {
  const text = String(ingredientsText || "");
  if (!text || !matchedOils.length) return text;
  const patterns = AVOIDED_OILS.filter((oil) => matchedOils.includes(oil.label)).map((oil) => oil.pattern);
  let highlighted = text;
  for (const pattern of patterns) {
    highlighted = highlighted.replace(new RegExp(pattern.source, "ig"), (match) => `[[${match}]]`);
  }
  return highlighted;
}

export async function lookupBarcodeOffline(barcode: string) {
  const code = String(barcode || "").replace(/\D/g, "");
  if (code.length < 8 || code.length > 14) {
    throw Object.assign(new Error("Enter a UPC or EAN barcode with 8 to 14 digits."), { status: 400 });
  }
  const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json`);
  if (!response.ok) {
    throw Object.assign(new Error("Open Food Facts is unavailable right now."), { status: 502 });
  }
  const payload = (await response.json()) as {
    status?: number;
    product?: {
      ingredients_text_en?: string;
      ingredients_text?: string;
      product_name_en?: string;
      product_name?: string;
      brands?: string;
      image_front_url?: string;
      image_url?: string;
      labels_tags?: string[];
    };
  };
  if (payload.status !== 1 || !payload.product) {
    return {
      found: false,
      barcode: code,
      classification: "Insufficient Information" as const,
      matchedOils: [] as string[],
      ingredientsText: "",
      productName: "",
      brand: "",
      imageUrl: "",
      source: "Open Food Facts",
      note: "No product record was found for that barcode. Paste the ingredient list to check it directly.",
    };
  }
  const product = payload.product;
  const ingredientsText = product.ingredients_text_en || product.ingredients_text || "";
  const classified = classifyIngredients(ingredientsText);
  return {
    found: true,
    barcode: code,
    productName: product.product_name_en || product.product_name || "",
    brand: product.brands || "",
    imageUrl: product.image_front_url || product.image_url || "",
    organic: Array.isArray(product.labels_tags) && product.labels_tags.some((tag) => String(tag).includes("organic")),
    source: "Open Food Facts",
    sourceUrl: `https://world.openfoodfacts.org/product/${code}`,
    note: ingredientsText
      ? "Classification uses only the ingredient list returned for this barcode and the listed avoided seed oils."
      : "This barcode record has no ingredient list, so the seed oil status cannot be determined.",
    ...classified,
    highlightedIngredients: highlightIngredients(classified.ingredientsText, classified.matchedOils),
  };
}
