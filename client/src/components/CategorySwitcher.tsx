import { CATEGORIES } from "../categories";
import type { CategoryId } from "../types";

type Props = {
  value: CategoryId;
  counts: Record<CategoryId, number>;
  onChange: (id: CategoryId) => void;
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
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`category-chip ${selected ? "is-active" : ""}`}
              style={{ ["--chip" as string]: cat.color }}
              onClick={() => onChange(cat.id)}
            >
              <span className="category-chip-label">{cat.label}</span>
              <span className="category-chip-count">{counts[cat.id]}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
