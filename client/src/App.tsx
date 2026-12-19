import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  cancelDemoSubscription,
  discoverNearby,
  fetchBillingStatus,
  fetchFeed,
  fetchMapPlaces,
  fetchPlace,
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
import type { CategoryId, MapBounds, MapPlace, Place, PlaceCounts, SortMode, ViewMode } from "./types";

const SAVE_KEY = "real-food-verified-saved";
const TOKEN_KEY = "real-food-verified-token";
const EMPTY_COUNTS: PlaceCounts = {
  all: 0,
  organic: 0,
  seed_oil_free: 0,
  maybe: 0,
  raw_dairy: 0,
  organic_grocery: 0,
  farmers_market: 0,
  bakery: 0,
  refined_sugar_free: 0,
  grass_fed_meat: 0,
  grass_fed_beef: 0,
  pork: 0,
  chicken: 0,
  corn_soy_free: 0,
  multi_category: 0,
};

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

function liveMatches(place: Place, category: CategoryId, query: string, includeMaybe: boolean) {
  if (!includeMaybe && place.categories.includes("maybe") && category !== "maybe") return false;
  if (category !== "all" && !place.categories.includes(category)) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [place.name, place.brand, place.venueType, place.city, place.region, place.country, place.address, place.notes, place.sourceLabel, ...(place.highlights || [])]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

export default function App() {
  const mobile = useIsMobile();
  const [feedPlaces, setFeedPlaces] = useState<Place[]>([]);
  const [mapPlaces, setMapPlaces] = useState<MapPlace[]>([]);
  const [mapClusters, setMapClusters] = useState<{ id: string; lat: number; lon: number; count: number }[]>([]);
  const [mapZoom, setMapZoom] = useState(2.4);
  const [livePlaces, setLivePlaces] = useState<Place[]>([]);
  const [counts, setCounts] = useState<PlaceCounts>(EMPTY_COUNTS);
  const [feedTotal, setFeedTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [category, setCategory] = useState<CategoryId>("all");
  const [includeMaybe, setIncludeMaybe] = useState(true);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [placeSearch, setPlaceSearch] = useState("");
  const [sort, setSort] = useState<SortMode>("featured");
  const [view, setView] = useState<ViewMode>("split");
  const [selected, setSelected] = useState<Place | null>(null);
  const [saved, setSaved] = useState<Set<string>>(loadSaved);
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [origin, setOrigin] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [status, setStatus] = useState("Loading the world map…");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [paywall, setPaywall] = useState(false);
  const [memberToken, setMemberToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [memberPlan, setMemberPlan] = useState<string | null>(null);
  const [flyTo, setFlyTo] = useState<{ lat: number; lon: number; zoom?: number; token: number } | null>(null);
  const [carouselOpen, setCarouselOpen] = useState(false);
  const feedRef = useRef<HTMLElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingMore = useRef(false);
  const isMember = Boolean(memberToken && memberPlan);
  const originPoint = origin || userLocation;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 220);
    return () => window.clearTimeout(timer);
  }, [query]);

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

  const queryBase = useMemo(
    () => ({
      q: debouncedQuery,
      category,
      includeMaybe,
      sort,
      lat: originPoint?.lat,
      lon: originPoint?.lon,
    }),
    [debouncedQuery, category, includeMaybe, sort, originPoint],
  );

  useEffect(() => {
    let cancelled = false;
    setPage(1);
    fetchFeed({ ...queryBase, page: 1, pageSize: 24 })
      .then((result) => {
        if (cancelled) return;
        setFeedPlaces(result.places);
        setFeedTotal(result.total);
        setHasMore(result.hasMore);
        setCounts(result.counts);
        setStatus(`${result.counts.all.toLocaleString()} spots on the Real Food Verified map`);
      })
      .catch(() => {
        if (!cancelled) setStatus("Could not load places. Refresh to try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [queryBase]);

  useEffect(() => {
    if (page === 1) return;
    let cancelled = false;
    loadingMore.current = true;
    fetchFeed({ ...queryBase, page, pageSize: 24 })
      .then((result) => {
        if (cancelled) return;
        setFeedPlaces((prev) => {
          const seen = new Set(prev.map((place) => place.id));
          return [...prev, ...result.places.filter((place) => !seen.has(place.id))];
        });
        setHasMore(result.hasMore);
        setFeedTotal(result.total);
      })
      .catch(() => undefined)
      .finally(() => {
        loadingMore.current = false;
      });
    return () => {
      cancelled = true;
    };
  }, [page, queryBase]);

  useEffect(() => {
    if (!bounds) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetchMapPlaces({ ...queryBase, bounds, zoom: mapZoom })
        .then((result) => {
          if (cancelled) return;
          setMapPlaces(result.places);
          setMapClusters(result.clusters || []);
        })
        .catch(() => undefined);
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bounds, mapZoom, queryBase]);

  useEffect(() => {
    const node = sentinelRef.current;
    const root = feedRef.current;
    if (!node || !root || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !loadingMore.current) {
          setPage((current) => current + 1);
        }
      },
      { root, rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, feedPlaces.length, view]);

  const visibleLive = useMemo(() => {
    return livePlaces
      .filter((place) => liveMatches(place, category, debouncedQuery, includeMaybe))
      .map((place) => ({
        ...place,
        distanceKm: originPoint ? haversineKm(originPoint.lat, originPoint.lon, place.lat, place.lon) : undefined,
      }));
  }, [livePlaces, category, debouncedQuery, includeMaybe, originPoint]);

  const visibleFeed = useMemo(() => {
    const byId = new Map<string, Place>();
    for (const place of [...visibleLive, ...feedPlaces]) byId.set(place.id, place);
    return [...byId.values()];
  }, [visibleLive, feedPlaces]);

  const visibleMap = useMemo(() => {
    const byId = new Map<string, MapPlace>();
    for (const place of mapPlaces) byId.set(place.id, place);
    for (const place of visibleLive) {
      if (!bounds) {
        byId.set(place.id, place);
        continue;
      }
      if (place.lat <= bounds.north && place.lat >= bounds.south && place.lon <= bounds.east && place.lon >= bounds.west) {
        byId.set(place.id, place);
      }
    }
    return [...byId.values()];
  }, [mapPlaces, visibleLive, bounds]);

  const activeLabel = CATEGORIES.find((c) => c.id === category)?.label ?? "All";

  async function openPlace(place: MapPlace | Place) {
    if ("address" in place && place.address != null && "highlights" in place) {
      setSelected(place as Place);
      return;
    }
    try {
      const full = await fetchPlace(place.id);
      setSelected({
        ...full,
        distanceKm: originPoint ? haversineKm(originPoint.lat, originPoint.lon, full.lat, full.lon) : place.distanceKm,
      });
    } catch {
      setStatus("Could not open that spot.");
    }
  }

  async function runDiscover(lat: number, lon: number, label: string, zoom = 11, nearest = true) {
    setBusy(true);
    if (nearest) setOrigin({ lat, lon, label });
    else setOrigin(null);
    setFlyTo({ lat, lon, zoom, token: Date.now() });
    if (nearest) setSort("nearest");
    setStatus(`Showing spots near ${label}.`);
    setBusy(false);
    try {
      const result = await discoverNearby(lat, lon);
      setLivePlaces(result.places);
      setStatus(result.message);
    } catch {
      setStatus("Live discovery is unavailable. Showing the Real Food Verified map.");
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
      const countrySearch = !hit.city || hit.label.toLowerCase() === hit.country.toLowerCase();
      await runDiscover(hit.lat, hit.lon, hit.label, countrySearch ? 4 : 11, !countrySearch);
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
    setSelected(mobile ? null : place);
    setView(mobile ? "map" : view === "feed" ? "split" : view);
    setFlyTo({ lat: place.lat, lon: place.lon, zoom: 14, token: Date.now() });
  }

  const showMap = view === "map" || view === "split";
  const showFeed = view === "feed" || view === "split";
  const mapOnlyMobile = mobile && view === "map";
  const resultCount = category === "all" ? counts.all : counts[category];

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
        <label className="maybe-toggle">
          <input type="checkbox" checked={includeMaybe} onChange={(e) => setIncludeMaybe(e.target.checked)} />
          Show Maybe spots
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
          {resultCount.toLocaleString()} {activeLabel === "All" ? "spots" : activeLabel.toLowerCase()}
          {origin ? ` · ${origin.label}` : ""}
          {feedTotal !== resultCount ? ` · ${feedTotal.toLocaleString()} in this list` : ""}
        </p>
      </div>

      <p className="status-line" role="status">
        {busy ? "Working…" : status}
      </p>

      <main className="stage">
        {showMap && (
          <section className="map-pane">
            <MapView
              places={visibleMap}
              clusters={mapClusters}
              selectedId={selected?.id ?? null}
              category={category}
              userLocation={userLocation}
              flyTo={flyTo}
              onSelect={(place) => void openPlace(place)}
              onBoundsChange={(nextBounds, zoom) => {
                setBounds(nextBounds);
                setMapZoom(zoom);
              }}
            />
            {mapOnlyMobile && carouselOpen && visibleMap.length > 0 && (
              <div className="map-carousel">
                <div className="map-carousel-head">
                  <strong>
                    {(visibleMap.length + mapClusters.reduce((sum, cluster) => sum + cluster.count, 0)).toLocaleString()} {activeLabel}
                  </strong>
                  <button type="button" className="text-btn" onClick={() => setCarouselOpen(false)}>
                    Hide
                  </button>
                </div>
                <div className="map-carousel-track">
                  {visibleMap.slice(0, 16).map((place) => (
                    <button key={place.id} type="button" className="carousel-card" onClick={() => void openPlace(place)}>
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
          <section className="feed-pane" aria-label="Scroll-through places" ref={feedRef}>
            {visibleFeed.length === 0 ? (
              <div className="empty-feed">
                <h2>No spots in this view</h2>
                <p>Try All, another category, or a wider city search.</p>
              </div>
            ) : (
              <>
                {visibleFeed.map((place) => (
                  <PlaceCard
                    key={place.id}
                    place={place}
                    category={category}
                    saved={saved.has(place.id)}
                    onOpen={() => void openPlace(place)}
                    onShowMap={() => showOnMap(place)}
                    onToggleSave={() => toggleSave(place.id)}
                  />
                ))}
                {hasMore && <div ref={sentinelRef} className="feed-sentinel">Loading more spots…</div>}
              </>
            )}
          </section>
        )}
      </main>

      {selected && (
        <PlaceDetail
          place={selected}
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
            setFeedPlaces((prev) => [place, ...prev]);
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
