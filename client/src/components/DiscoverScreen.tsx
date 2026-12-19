import { useEffect, useState, type FormEvent } from "react";
import { fetchHome, formatDistance, type HomeSections } from "../api";
import { placeIconKind, type IconKind } from "../categories";
import { PlaceIcon } from "../icons";
import type { FoodPreferences } from "../preferences";
import type { CategoryId, Place } from "../types";
import { LogoSlot } from "./LogoSlot";

const CATEGORY_CARDS: { id: CategoryId; label: string; icon: IconKind; pref?: keyof FoodPreferences }[] = [
  { id: "seed_oil_free", label: "Seed Oil-Free Restaurants", icon: "plate-seed-oil", pref: "avoidSeedOils" },
  { id: "organic", label: "Organic Restaurants", icon: "plate-organic", pref: "organic" },
  { id: "raw_dairy", label: "Raw Milk", icon: "raw-milk", pref: "rawMilk" },
  { id: "grass_fed_beef", label: "Grass-Fed Beef", icon: "beef", pref: "grassFedBeef" },
  { id: "chicken", label: "Chicken & Eggs", icon: "chicken", pref: "chicken" },
  { id: "pork", label: "Pork", icon: "pork", pref: "pork" },
  { id: "corn_soy_free", label: "Corn & Soy Free", icon: "chicken" },
  { id: "farm", label: "Local Farms", icon: "beef", pref: "localFarms" },
  { id: "organic_grocery", label: "Grocery Stores", icon: "grocery" },
  { id: "farmers_market", label: "Farmers Markets", icon: "market" },
];

type Props = {
  locationLabel: string;
  origin: { lat: number; lon: number } | null;
  prefs: FoodPreferences;
  onSearch: (query: string) => void;
  onLocate: () => void;
  onOpenCategory: (category: CategoryId) => void;
  onOpenPlace: (place: Place) => void;
};

function evidenceLabel(source: string) {
  if (source === "osm") return "Unverified";
  if (source === "community") return "Community Reported";
  return "RFV Verified";
}

function Rail({
  title,
  places,
  onOpenPlace,
}: {
  title: string;
  places: Place[];
  onOpenPlace: (place: Place) => void;
}) {
  if (!places.length) return null;
  return (
    <section className="discover-rail">
      <h2>{title}</h2>
      <div className="discover-rail-track">
        {places.map((place) => (
          <button key={`${title}-${place.id}`} type="button" className="discover-card" onClick={() => onOpenPlace(place)}>
            <PlaceIcon kind={placeIconKind(place)} size={28} />
            <strong>{place.name}</strong>
            <span>{[place.city, place.region].filter(Boolean).join(", ") || place.country}</span>
            <small>
              {place.distanceKm != null ? `${formatDistance(place.distanceKm)} · ` : ""}
              {evidenceLabel(place.source)}
            </small>
          </button>
        ))}
      </div>
    </section>
  );
}

export function DiscoverScreen({ locationLabel, origin, prefs, onSearch, onLocate, onOpenCategory, onOpenPlace }: Props) {
  const [query, setQuery] = useState("");
  const [sections, setSections] = useState<HomeSections | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchHome(origin?.lat, origin?.lon)
      .then((data) => {
        if (!cancelled) setSections(data);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load nearby discoveries.");
      });
    return () => {
      cancelled = true;
    };
  }, [origin?.lat, origin?.lon]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (query.trim()) onSearch(query.trim());
  }

  const rails = [
    { title: origin ? "Verified restaurants near you" : "Verified restaurants", places: sections?.restaurants || [], weight: prefs.avoidSeedOils || prefs.organic ? 2 : 1 },
    { title: "Local farms worth discovering", places: sections?.farms || [], weight: prefs.localFarms || prefs.regenerative ? 2 : 1 },
    { title: "Verified locations", places: sections?.recent || [], weight: 1 },
    { title: "Featured ranches", places: sections?.ranches || [], weight: prefs.grassFedBeef ? 3 : 1 },
    { title: "Farm-to-table restaurants", places: sections?.farmToTable || [], weight: 1 },
    { title: "Real food available for delivery", places: sections?.delivery || [], weight: 1 },
  ];

  if (prefs.rawMilk) {
    rails.unshift({
      title: "Raw milk locations",
      places: (sections?.farms || []).filter((place) => place.categories.includes("raw_dairy")),
      weight: 4,
    });
  }
  rails.sort((a, b) => b.weight - a.weight);

  const cards = [...CATEGORY_CARDS].sort((a, b) => Number(Boolean(b.pref && prefs[b.pref])) - Number(Boolean(a.pref && prefs[a.pref])));

  return (
    <div className="discover-screen">
      <header className="discover-hero">
        <div className="discover-brand">
          <LogoSlot />
          <div>
            <p className="brand-kicker">Real Food. Real Transparency.</p>
            <h1>Real Food Verified</h1>
          </div>
        </div>
        <button type="button" className="location-pill" onClick={onLocate}>
          {locationLabel}
        </button>
      </header>

      <form className="discover-search" onSubmit={submit}>
        <label className="sr-only" htmlFor="discover-search">
          Find real food near you
        </label>
        <input
          id="discover-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find real food near you"
        />
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      <section className="category-cards" aria-label="Food categories">
        {cards.map((card) => (
          <button key={card.label} type="button" className="category-card" onClick={() => onOpenCategory(card.id)}>
            <PlaceIcon kind={card.icon} size={34} />
            <span>{card.label}</span>
          </button>
        ))}
      </section>

      {error && <p className="form-error">{error}</p>}
      {rails.map((rail) => (
        <Rail key={rail.title} title={rail.title} places={rail.places} onOpenPlace={onOpenPlace} />
      ))}
    </div>
  );
}
