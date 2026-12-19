import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  cancelDemoSubscription,
  discoverNearby,
  fetchBillingStatus,
  fetchPlaces,
  haversineKm,
  searchPlaces,
} from "./api";
import { CATEGORIES } from "./categories";
import { AddSpotModal } from "./components/AddSpotModal";
import { CategorySwitcher } from "./components/CategorySwitcher";
import { LogoSlot } from "./components/LogoSlot";
import { MapView } from "./components/MapView";
import { PlaceCard } from "./components/PlaceCard";
import { PlaceDetail } from "./components/PlaceDetail";
import { SubscriptionModal } from "./components/SubscriptionModal";
import type { CategoryId, Place, SortMode, ViewMode } from "./types";

const SAVE_KEY = "real-food-verified-saved";
const TOKEN_KEY = "real-food-verified-token";

function loadSaved() {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem(SAVE_KEY) || "[]"));
  } catch {
    return new Set<string>();
  }
}

function useIsMobile() {
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 860px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 860px)");
    const onChange = () => setMobile(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return mobile;
}

export default function App() {
  const mobile = useIsMobile();
  const [places, setPlaces] = useState<Place[]>([]);
  const [livePlaces, setLivePlaces] = useState<Place[]>([]);
  const [category, setCategory] = useState<CategoryId>("all");
  const [query, setQuery] = useState("");
  const [placeSearch, setPlaceSearch] = useState("");
  const [sort, setSort] = useState<SortMode>("featured");
  const [view, setView] = useState<ViewMode>("split");
  const [selected, setSelected] = useState<Place | null>(null);
  const [saved, setSaved] = useState<Set<string>>(loadSaved);
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [origin, setOrigin] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [status, setStatus] = useState("Loading the world map…");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [paywall, setPaywall] = useState(false);
  const [memberToken, setMemberToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [memberPlan, setMemberPlan] = useState<string | null>(null);
  const [flyTo, setFlyTo] = useState<{ lat: number; lon: number; zoom?: number; token: number } | null>(null);
  const [carouselOpen, setCarouselOpen] = useState(true);
  const isMember = Boolean(memberToken && memberPlan);

  useEffect(() => {
    fetchPlaces()
      .then((rows) => {
        setPlaces(rows);
        setStatus(`${rows.length} curated and community spots on the map`);
      })
      .catch(() => setStatus("Could not load places. Refresh to try again."));
  }, []);

  useEffect(() => {
    if (!memberToken) {
      setMemberPlan(null);
      return;
    }
    fetchBillingStatus(memberToken)
      .then((status) => {
        if (status.active) setMemberPlan(status.plan);
        else {
          localStorage.removeItem(TOKEN_KEY);
          setMemberToken(null);
          setMemberPlan(null);
        }
      })
      .catch(() => undefined);
  }, [memberToken]);

  useEffect(() => {
    localStorage.setItem(SAVE_KEY, JSON.stringify([...saved]));
  }, [saved]);

  useEffect(() => {
    if (mobile && view === "split") setView("map");
    if (!mobile && view !== "split" && view !== "map" && view !== "feed") setView("split");
  }, [mobile, view]);

  const merged = useMemo(() => {
    const byId = new Map<string, Place>();
    for (const place of [...places, ...livePlaces]) byId.set(place.id, place);
    const originPoint = origin || userLocation;
    return [...byId.values()].map((place) => ({
      ...place,
      distanceKm: originPoint ? haversineKm(originPoint.lat, originPoint.lon, place.lat, place.lon) : undefined,
    }));
  }, [places, livePlaces, origin, userLocation]);

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return merged;
    return merged.filter((place) =>
      [place.name, place.city, place.region, place.country, place.address, place.notes, ...(place.highlights || [])]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [merged, query]);

  const counts = useMemo(() => {
    const next = {
      all: searched.length,
      organic: 0,
      seed_oil_free: 0,
      raw_dairy: 0,
      organic_grocery: 0,
      farmers_market: 0,
    } as Record<CategoryId, number>;
    for (const place of searched) {
      for (const cat of place.categories) next[cat] += 1;
    }
    return next;
  }, [searched]);

  const visible = useMemo(() => {
    const filtered = category === "all" ? searched : searched.filter((p) => p.categories.includes(category));
    const sorted = [...filtered];
    if (sort === "az") sorted.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "nearest" && (origin || userLocation)) {
      sorted.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
    } else {
      sorted.sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
    }
    return sorted;
  }, [searched, category, sort, origin, userLocation]);

  const activeLabel = CATEGORIES.find((c) => c.id === category)?.label ?? "All";

  async function runDiscover(lat: number, lon: number, label: string) {
    setBusy(true);
    setOrigin({ lat, lon, label });
    setFlyTo({ lat, lon, zoom: 11, token: Date.now() });
    setSort("nearest");
    try {
      const result = await discoverNearby(lat, lon);
      setLivePlaces(result.places);
      setStatus(result.message);
    } catch {
      setStatus("Live discovery is unavailable. Showing the curated Real Food Verified map.");
    } finally {
      setBusy(false);
    }
  }

  function locateMe() {
    if (!navigator.geolocation) {
      setStatus("This browser cannot share location. Search a city instead.");
      return;
    }
    setBusy(true);
    setStatus("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setUserLocation({ lat, lon });
        void runDiscover(lat, lon, "Near you");
      },
      () => {
        setBusy(false);
        setStatus("Location permission was declined. Search a city or country instead.");
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  async function onCitySearch(e: FormEvent) {
    e.preventDefault();
    const q = placeSearch.trim();
    if (!q) return;
    setBusy(true);
    setStatus(`Searching for ${q}…`);
    try {
      const results = await searchPlaces(q);
      if (!results.length) {
        setStatus(`No map match for “${q}”. Try a city or country name.`);
        return;
      }
      const hit = results[0];
      await runDiscover(hit.lat, hit.lon, hit.label);
    } catch {
      setStatus("City search is unavailable right now.");
    } finally {
      setBusy(false);
    }
  }

  function toggleSave(id: string) {
    setSaved((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function requestAddSpot() {
    if (isMember) setAdding(true);
    else setPaywall(true);
  }

  async function endMembership() {
    if (!memberToken) return;
    try {
      await cancelDemoSubscription(memberToken);
    } catch {
      // Preview cancel should still clear the local session.
    }
    localStorage.removeItem(TOKEN_KEY);
    setMemberToken(null);
    setMemberPlan(null);
    setAdding(false);
    setStatus("Demo membership ended. Adding a spot now opens the subscription screen.");
  }

  function showOnMap(place: Place) {
    setSelected(place);
    setView(mobile ? "map" : view === "feed" ? "split" : view);
    setFlyTo({ lat: place.lat, lon: place.lon, zoom: 14, token: Date.now() });
  }

  const showMap = view === "map" || view === "split";
  const showFeed = view === "feed" || view === "split";
  const mapOnlyMobile = mobile && view === "map";

  return (
    <div className={`app view-${view} ${mobile ? "is-mobile" : "is-desktop"}`}>
      <header className="topbar">
        <div className="brand">
          <LogoSlot />
          <div>
            <p className="brand-kicker">Worldwide real food map</p>
            <h1>Real Food Verified</h1>
          </div>
        </div>
        <form className="city-search" onSubmit={onCitySearch}>
          <label className="sr-only" htmlFor="city-search">
            Search a city or country
          </label>
          <input
            id="city-search"
            value={placeSearch}
            onChange={(e) => setPlaceSearch(e.target.value)}
            placeholder="Jump to a city or country"
          />
          <button type="submit" className="btn btn-secondary" disabled={busy}>
            Search
          </button>
        </form>
        <div className="top-actions">
          <button type="button" className="btn btn-primary" onClick={locateMe} disabled={busy}>
            Near Me
          </button>
          {isMember ? (
            <button type="button" className="btn btn-ghost" onClick={() => void endMembership()}>
              Member · {memberPlan}
            </button>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => setPaywall(true)}>
              Subscribe
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={requestAddSpot}>
            Add a Spot
          </button>
        </div>
      </header>

      <CategorySwitcher value={category} counts={counts} onChange={setCategory} />

      <div className="toolbar">
        <label className="feed-search">
          <span className="sr-only">Filter places</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search names, cities, fats, markets…" />
        </label>
        <label className="sort">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as SortMode)}>
            <option value="featured">Featured / Curated</option>
            <option value="nearest" disabled={!origin && !userLocation}>
              Nearest
            </option>
            <option value="az">A–Z</option>
          </select>
        </label>
        <div className="view-toggle" role="group" aria-label="View mode">
          {mobile ? (
            <>
              <button type="button" className={view === "map" ? "is-active" : ""} onClick={() => setView("map")}>
                Map
              </button>
              <button type="button" className={view === "feed" ? "is-active" : ""} onClick={() => setView("feed")}>
                Scroll Feed
              </button>
            </>
          ) : (
            <>
              <button type="button" className={view === "split" ? "is-active" : ""} onClick={() => setView("split")}>
                Split View
              </button>
              <button type="button" className={view === "map" ? "is-active" : ""} onClick={() => setView("map")}>
                Map Only
              </button>
              <button type="button" className={view === "feed" ? "is-active" : ""} onClick={() => setView("feed")}>
                Scroll Feed
              </button>
            </>
          )}
        </div>
        <p className="result-count">
          {visible.length} {activeLabel === "All" ? "spots" : activeLabel.toLowerCase()}
          {origin ? ` · ${origin.label}` : ""}
        </p>
      </div>

      <p className="status-line" role="status">
        {busy ? "Working…" : status}
      </p>

      <main className="stage">
        {showMap && (
          <section className="map-pane">
            <MapView
              places={visible}
              selectedId={selected?.id ?? null}
              category={category}
              userLocation={userLocation}
              flyTo={flyTo}
              onSelect={setSelected}
            />
            {mapOnlyMobile && carouselOpen && visible.length > 0 && (
              <div className="map-carousel">
                <div className="map-carousel-head">
                  <strong>
                    {visible.length} {activeLabel}
                  </strong>
                  <button type="button" className="text-btn" onClick={() => setCarouselOpen(false)}>
                    Hide
                  </button>
                </div>
                <div className="map-carousel-track">
                  {visible.slice(0, 16).map((place) => (
                    <button key={place.id} type="button" className="carousel-card" onClick={() => setSelected(place)}>
                      <span>{place.name}</span>
                      <small>{place.city || place.country}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {mapOnlyMobile && !carouselOpen && (
              <button type="button" className="carousel-reopen" onClick={() => setCarouselOpen(true)}>
                Show nearby cards
              </button>
            )}
          </section>
        )}

        {showFeed && (
          <section className="feed-pane" aria-label="Scroll-through places">
            {visible.length === 0 ? (
              <div className="empty-feed">
                <h2>No spots in this view</h2>
                <p>Try All, another category, or a wider city search.</p>
              </div>
            ) : (
              visible.map((place) => (
                <PlaceCard
                  key={place.id}
                  place={place}
                  saved={saved.has(place.id)}
                  onOpen={() => setSelected(place)}
                  onShowMap={() => showOnMap(place)}
                  onToggleSave={() => toggleSave(place.id)}
                />
              ))
            )}
          </section>
        )}
      </main>

      {selected && (
        <PlaceDetail
          place={visible.find((p) => p.id === selected.id) || selected}
          saved={saved.has(selected.id)}
          onClose={() => setSelected(null)}
          onToggleSave={() => toggleSave(selected.id)}
          onShowMap={() => showOnMap(selected)}
        />
      )}

      {paywall && (
        <SubscriptionModal
          onClose={() => setPaywall(false)}
          onSubscribed={(token, plan) => {
            localStorage.setItem(TOKEN_KEY, token);
            setMemberToken(token);
            setMemberPlan(plan);
            setPaywall(false);
            setAdding(true);
            setStatus("Demo membership is active. You can add a restaurant or spot.");
          }}
        />
      )}

      {adding && memberToken && (
        <AddSpotModal
          token={memberToken}
          onClose={() => setAdding(false)}
          onCreated={(place) => {
            setPlaces((prev) => [place, ...prev]);
            setAdding(false);
            setSelected(place);
            setFlyTo({ lat: place.lat, lon: place.lon, zoom: 13, token: Date.now() });
            setStatus(`${place.name} is now on the map and in the scroll feed.`);
          }}
        />
      )}
    </div>
  );
}
