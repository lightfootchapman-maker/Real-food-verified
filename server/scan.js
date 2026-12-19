const AVOIDED_OILS = [
  { id: "canola", label: "Canola oil", pattern: /\bcanola(?:\s+oil)?\b/i },
  { id: "soybean", label: "Soybean oil", pattern: /\b(?:soybean|soya|soy)\s+oil\b/i },
  { id: "sunflower", label: "Sunflower oil", pattern: /\bsunflower(?:\s+oil)?\b/i },
  { id: "safflower", label: "Safflower oil", pattern: /\bsafflower(?:\s+oil)?\b/i },
  { id: "corn", label: "Corn oil", pattern: /\b(?:corn|maize)\s+oil\b/i },
  { id: "cottonseed", label: "Cottonseed oil", pattern: /\bcottonseed(?:\s+oil)?\b/i },
  { id: "grapeseed", label: "Grapeseed oil", pattern: /\bgrape\s*seed(?:\s+oil)?\b/i },
  { id: "rice-bran", label: "Rice bran oil", pattern: /\brice\s+bran(?:\s+oil)?\b/i },
  { id: "peanut", label: "Peanut oil", pattern: /\bpeanut\s+oil\b/i },
  { id: "vegetable", label: "Vegetable oil blend", pattern: /\bvegetable\s+oils?\b/i },
];

export function classifyIngredients(ingredientsText) {
  const text = String(ingredientsText || "").trim();
  if (!text) {
    return {
      classification: "Insufficient Information",
      matchedOils: [],
      ingredientsText: "",
    };
  }
  const matchedOils = AVOIDED_OILS.filter((oil) => oil.pattern.test(text)).map((oil) => oil.label);
  return {
    classification: matchedOils.length ? "Contains Listed Seed Oils" : "Seed Oil-Free",
    matchedOils,
    ingredientsText: text,
  };
}

export function highlightIngredients(ingredientsText, matchedOils) {
  const text = String(ingredientsText || "");
  if (!text || !matchedOils.length) return text;
  const patterns = AVOIDED_OILS.filter((oil) => matchedOils.includes(oil.label)).map((oil) => oil.pattern);
  let highlighted = text;
  for (const pattern of patterns) {
    highlighted = highlighted.replace(new RegExp(pattern.source, "ig"), (match) => `[[${match}]]`);
  }
  return highlighted;
}

export async function lookupBarcode(barcode) {
  const code = String(barcode || "").replace(/\D/g, "");
  if (code.length < 8 || code.length > 14) {
    const err = new Error("Enter a UPC or EAN barcode with 8 to 14 digits.");
    err.status = 400;
    throw err;
  }
  const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json`, {
    headers: { "User-Agent": "RealFoodVerified/1.0 (ingredient check)" },
  });
  if (!response.ok) {
    const err = new Error("Open Food Facts is unavailable right now.");
    err.status = 502;
    throw err;
  }
  const payload = await response.json();
  if (payload.status !== 1 || !payload.product) {
    return {
      found: false,
      barcode: code,
      classification: "Insufficient Information",
      matchedOils: [],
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
