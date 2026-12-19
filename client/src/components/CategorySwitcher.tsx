import { CATEGORIES, type IconKind } from "../categories";
import { PlaceIcon } from "../icons";
import type { CategoryId } from "../types";

type Props = {
  value: CategoryId;
  counts: Record<CategoryId, number>;
  onChange: (id: CategoryId) => void;
};

const CATEGORY_ICONS: Partial<Record<CategoryId, IconKind>> = {
  all: "plate-other",
  organic: "plate-organic",
  seed_oil_free: "plate-seed-oil",
  maybe: "plate-other",
  raw_dairy: "raw-milk",
  farm: "farm",
  grass_fed_beef: "beef",
  grass_fed_meat: "beef",
  pork: "pork",
  chicken: "chicken",
  game_meat: "beef",
  corn_soy_free: "corn-soy",
  organic_grocery: "grocery",
  farmers_market: "market",
  bakery: "plate-other",
  refined_sugar_free: "plate-other",
  multi_category: "farm",
  rfv_verified: "plate-verified",
};

export function CategorySwitcher({ value, counts, onChange }: Props) {
  return (
    <section className="category-switcher" aria-label="Show one kind of place">
      <div className="category-switcher-copy">
        <p className="eyebrow">Browse by type</p>
        <h2>Show just one kind of real food spot</h2>
      </div>
      <div className="category-switcher-row" role="tablist" aria-label="Place categories">
        {CATEGORIES.filter((cat) => cat.id !== "grass_fed_meat").map((cat) => {
          const selected = value === cat.id;
          const icon = CATEGORY_ICONS[cat.id];
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`category-chip ${selected ? "is-active" : ""} ${cat.id === "seed_oil_free" ? "is-gold" : ""} ${cat.id === "organic" || cat.id === "organic_grocery" ? "is-leaf" : ""} ${cat.id === "rfv_verified" ? "is-diamond" : ""}`}
              style={{ ["--chip" as string]: cat.color }}
              onClick={() => onChange(cat.id)}
            >
              {icon ? <PlaceIcon kind={icon} size={18} /> : null}
              <span className="category-chip-label">{cat.label}</span>
              <span className="category-chip-count">{counts[cat.id]}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
