import { Beef, Egg, Leaf, MapPinned, Milk, ShieldCheck, Store, Tractor, WheatOff } from "lucide-react";
import { CATEGORIES } from "../categories";
import { PlaceIcon } from "../icons";
import type { CategoryId } from "../types";

type Props = {
  value: CategoryId;
  counts: Record<CategoryId, number>;
  onChange: (id: CategoryId) => void;
};

const LUCIDE_ICONS: Partial<Record<CategoryId, typeof Leaf>> = {
  all: MapPinned,
  organic: Leaf,
  seed_oil_free: Leaf,
  maybe: Leaf,
  raw_dairy: Milk,
  farm: Tractor,
  grass_fed_beef: Beef,
  grass_fed_meat: Beef,
  pork: Beef,
  chicken: Egg,
  game_meat: Beef,
  corn_soy_free: WheatOff,
  organic_grocery: Store,
  farmers_market: Store,
  bakery: Store,
  refined_sugar_free: Leaf,
  multi_category: Tractor,
  rfv_verified: ShieldCheck,
};

export function CategorySwitcher({ value, counts, onChange }: Props) {
  return (
    <section className="category-switcher" aria-label="Show one kind of place">
      <div className="category-switcher-copy">
        <p className="eyebrow">Browse by type</p>
        <h2>Show just one kind of real food spot</h2>
      </div>
      <div className="category-switcher-row" role="tablist" aria-label="Place categories">
        {CATEGORIES.map((cat) => {
          const selected = value === cat.id;
          const Icon = LUCIDE_ICONS[cat.id];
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
              {cat.id === "rfv_verified" ? <PlaceIcon kind="plate-verified" size={18} /> : Icon ? <Icon size={16} aria-hidden="true" /> : null}
              <span className="category-chip-label">{cat.label}</span>
              <span className="category-chip-count">{counts[cat.id]}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
