import { useEffect, useMemo, useState } from "react";
import { fetchFeed } from "../api";
import {
  DEFAULT_MAP_FILTERS,
  activeFilterCount,
  type MapFilterState,
  type VerificationFilter,
} from "../filterState";
import { FOOD_STANDARDS, LOCATION_TYPES, VERIFICATION_TIERS, type FoodStandard, type LocationType } from "../placeMatch";
import type { IconKind } from "../categories";
import { PlaceIcon } from "../icons";
import type { PlaceCounts, RadiusMiles } from "../types";
import { ModalPortal } from "./ModalPortal";

const LOCATION_ICONS: Record<LocationType, IconKind> = {
  restaurant: "plate-seed-oil",
  farm: "farm",
  ranch: "beef",
  grocery: "grocery",
  market: "market",
  raw_milk: "raw-milk",
};

const STANDARD_ICONS: Record<FoodStandard, IconKind> = {
  seed_oil_free: "plate-seed-oil",
  organic: "plate-organic",
  grass_fed: "beef",
  corn_soy_free: "corn-soy",
  pasture_raised: "chicken",
  refined_sugar_free: "plate-other",
};

const DISTANCE_CHIPS: { id: RadiusMiles; label: string }[] = [
  { id: 5, label: "5 miles" },
  { id: 10, label: "10 miles" },
  { id: 25, label: "25 miles" },
  { id: 50, label: "50 miles" },
  { id: 100, label: "100 miles" },
  { id: "nationwide", label: "Nationwide" },
];

type Props = {
  open: boolean;
  value: MapFilterState;
  counts: PlaceCounts;
  query: string;
  origin: { lat: number; lon: number } | null;
  verifiedIds: string[];
  onClose: () => void;
  onApply: (next: MapFilterState) => void;
  onNeedLocation: () => void;
};

function toggleValue<T extends string>(list: T[], value: T) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function FilterSheet({ open, value, counts, query, origin, verifiedIds, onClose, onApply, onNeedLocation }: Props) {
  const [draft, setDraft] = useState<MapFilterState>(value);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [matchCount, setMatchCount] = useState(counts.all);
  const [countBusy, setCountBusy] = useState(false);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCountBusy(true);
    const radiusMiles = draft.radius === "nationwide" ? null : draft.radius;
    fetchFeed({
      q: query,
      category: draft.category,
      includeMaybe: draft.includeUnverified,
      locationTypes: draft.locationTypes,
      foodStandards: draft.foodStandards,
      verificationFilter: draft.verificationFilter,
      lat: origin?.lat,
      lon: origin?.lon,
      radiusMiles,
      verifiedIds,
      page: 1,
      pageSize: 1,
    })
      .then((result) => {
        if (!cancelled) setMatchCount(result.total);
      })
      .catch(() => {
        if (!cancelled) setMatchCount(0);
      })
      .finally(() => {
        if (!cancelled) setCountBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, draft, query, origin, verifiedIds]);

  const activeCount = useMemo(() => activeFilterCount(draft), [draft]);

  if (!open) return null;

  function setRadius(next: RadiusMiles) {
    if (next !== "nationwide" && !origin) {
      onNeedLocation();
      return;
    }
    setDraft((current) => ({ ...current, radius: next }));
  }

  return (
    <ModalPortal>
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="filter-sheet" role="dialog" aria-modal="true" aria-labelledby="filters-title" onClick={(event) => event.stopPropagation()}>
        <div className="filter-sheet-head">
          <div>
            <h2 id="filters-title">Filters</h2>
            {activeCount > 0 ? <span className="filter-count-badge">{activeCount} active</span> : null}
          </div>
          <div className="filter-sheet-head-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setDraft({ ...DEFAULT_MAP_FILTERS, locationTypes: [], foodStandards: [] })}
            >
              Reset All
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="filter-sheet-body">
          <section className="filter-section">
            <h3>Location type</h3>
            <div className="filter-chip-grid">
              {LOCATION_TYPES.map((item) => {
                const selected = draft.locationTypes.includes(item.id);
                const count =
                  item.id === "farm"
                    ? counts.farm
                    : item.id === "restaurant"
                      ? counts.restaurant
                      : item.id === "ranch"
                        ? counts.ranch
                        : item.id === "grocery"
                          ? counts.grocery
                          : item.id === "market"
                            ? counts.market
                            : counts.raw_milk;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`filter-chip ${selected ? "is-active" : ""}`}
                    aria-pressed={selected}
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        category: "all",
                        locationTypes: toggleValue(current.locationTypes, item.id),
                      }))
                    }
                  >
                    <span className="filter-chip-label">
                      <PlaceIcon kind={LOCATION_ICONS[item.id]} size={22} />
                      {item.label}
                    </span>
                    <small>{Number(count).toLocaleString()}</small>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="filter-section">
            <h3>Food standards</h3>
            <div className="filter-chip-grid">
              {FOOD_STANDARDS.map((item) => {
                const selected = draft.foodStandards.includes(item.id);
                const count =
                  item.id === "seed_oil_free"
                    ? counts.standard_seed_oil_free ?? counts.seed_oil_free
                    : item.id === "organic"
                      ? counts.certified_organic ?? 0
                      : item.id === "grass_fed"
                        ? counts.grass_fed ?? counts.grass_fed_beef
                        : item.id === "corn_soy_free"
                          ? counts.standard_corn_soy_free ?? counts.corn_soy_free
                          : item.id === "pasture_raised"
                            ? counts.pasture_raised ?? 0
                            : counts.standard_sugar_free ?? counts.refined_sugar_free;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`filter-chip ${selected ? "is-active" : ""}`}
                    aria-pressed={selected}
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        category: "all",
                        foodStandards: toggleValue(current.foodStandards, item.id),
                      }))
                    }
                  >
                    <span className="filter-chip-label">
                      <PlaceIcon kind={STANDARD_ICONS[item.id]} size={22} />
                      {item.label}
                    </span>
                    <small>{Number(count || 0).toLocaleString()}</small>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="filter-section">
            <h3>Verification status</h3>
            <div className="filter-chip-grid">
              <button
                type="button"
                className={`filter-chip ${draft.verificationFilter === "all" ? "is-active" : ""}`}
                aria-pressed={draft.verificationFilter === "all"}
                onClick={() => setDraft((current) => ({ ...current, verificationFilter: "all" }))}
              >
                All levels
              </button>
              {VERIFICATION_TIERS.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  className={`filter-chip ${draft.verificationFilter === tier ? "is-active" : ""}`}
                  aria-pressed={draft.verificationFilter === tier}
                  onClick={() => setDraft((current) => ({ ...current, verificationFilter: tier as VerificationFilter }))}
                >
                  {tier}
                </button>
              ))}
            </div>
          </section>

          <section className="filter-section">
            <h3>Distance</h3>
            <div className="filter-chip-grid">
              {DISTANCE_CHIPS.map((item) => (
                <button
                  key={String(item.id)}
                  type="button"
                  className={`filter-chip ${draft.radius === item.id ? "is-active" : ""}`}
                  aria-pressed={draft.radius === item.id}
                  onClick={() => setRadius(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          <section className="filter-section">
            <button type="button" className="filter-advanced-toggle" onClick={() => setAdvancedOpen((openState) => !openState)}>
              Advanced filters
              <span>{advancedOpen ? "Hide" : "Show"}</span>
            </button>
            {advancedOpen && (
              <div className="filter-advanced">
                <div className="filter-chip-grid">
                  <button
                    type="button"
                    className={`filter-chip ${draft.radius === 250 ? "is-active" : ""}`}
                    onClick={() => setRadius(250)}
                  >
                    250 miles
                  </button>
                  <button
                    type="button"
                    className={`filter-chip ${draft.category === "maybe" ? "is-active" : ""}`}
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        category: current.category === "maybe" ? "all" : "maybe",
                      }))
                    }
                  >
                    Unconfirmed Seed Oil Status
                    <small>{counts.maybe.toLocaleString()}</small>
                  </button>
                  <button
                    type="button"
                    className={`filter-chip ${draft.category === "bakery" ? "is-active" : ""}`}
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        category: current.category === "bakery" ? "all" : "bakery",
                      }))
                    }
                  >
                    Bakeries
                    <small>{counts.bakery.toLocaleString()}</small>
                  </button>
                </div>
                <label className="maybe-toggle">
                  <input
                    type="checkbox"
                    checked={draft.includeUnverified}
                    onChange={(event) => setDraft((current) => ({ ...current, includeUnverified: event.target.checked }))}
                  />
                  Include unverified locations
                </label>
                <p className="fine-print">
                  All directory listings show by default. Unverified spots stay labeled Public Directory or Unverified. Turn this off to hide unconfirmed seed oil status spots.
                </p>
              </div>
            )}
          </section>

          {matchCount === 0 && (
            <div className="empty-feed filter-empty">
              <h2>No locations match</h2>
              <p>Try fewer filters, a wider distance, or reset to see the full directory again.</p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDraft({ ...DEFAULT_MAP_FILTERS, locationTypes: [], foodStandards: [] })}
              >
                Reset Filters
              </button>
            </div>
          )}
        </div>

        <div className="filter-sheet-footer">
          <button type="button" className="btn btn-primary filter-apply-btn" onClick={() => onApply(draft)} disabled={countBusy}>
            Apply Filters ({matchCount.toLocaleString()} spots)
          </button>
        </div>
      </section>
    </div>
    </ModalPortal>
  );
}
