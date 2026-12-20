import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  cancelDemoSubscription,
  discoverNearby,
  fetchAccount,
  apiUrl,
  fetchAuthConfig,
  fetchBillingStatus,
  fetchFeed,
  fetchMapPlaces,
  fetchPlace,
  type MapCluster,
  haversineKm,
  logoutAccount,
  migrateAccount,
  saveAccountPreferences,
  saveAccountSaved,
  searchPlaces,
  fetchVerifications,
  requestPlaceVerification,
  resolveVerificationRequest,
  setPlaceVerified,
  deleteLocalAccount,
  startLocalAccountSignIn,
  startLocalGoogleSignIn,
  type AuthConfig,
} from "./api";
import { canUseGoogleSignIn, clearLegacyAccount, isNativeAppShell, loadGoogleScript, signInWithGoogle, type LocalAccountUser } from "./accountAuth";
import { isNativeIOS, syncNativePlusEntitlement } from "./storekit";
import { CATEGORIES, placeIconKind } from "./categories";
import { lastCheckedDate } from "./evidence";
import { cityDistanceLine, directionsHref, foodStandardsSummary, regionName } from "./placeFormat";
import { PlaceIcon } from "./icons";
import { Bookmark, ListFilter, Navigation, Search } from "lucide-react";
import { MapBottomSheet, type SheetSnap } from "./components/MapBottomSheet";
import { ModalPortal } from "./components/ModalPortal";
import { VerificationBadge } from "./components/VerificationBadge";
import { AddSpotModal } from "./components/AddSpotModal";
import { BottomNav } from "./components/BottomNav";
import { CategorySwitcher } from "./components/CategorySwitcher";
import { DiscoverScreen } from "./components/DiscoverScreen";
import { NewTrendingScreen } from "./components/NewTrendingScreen";
import { SubmitTrendingModal } from "./components/SubmitTrendingModal";
import { LogoSlot } from "./components/LogoSlot";
import { MapView } from "./components/MapView";
import { Onboarding } from "./components/Onboarding";
import { PlaceCard } from "./components/PlaceCard";
import { PlaceDetail } from "./components/PlaceDetail";
import { ProfileScreen } from "./components/ProfileScreen";
import { SavedScreen } from "./components/SavedScreen";
import { ScanScreen } from "./components/ScanScreen";
import { SignInModal } from "./components/SignInModal";
import { SubscriptionModal } from "./components/SubscriptionModal";
import { DEFAULT_PREFERENCES, loadPreferences, savePreferences, type FoodPreferences } from "./preferences";
import { activeFilterCount, categoryToFilters, loadMapFilters, nextWiderRadius, saveMapFilters, type MapFilterState, type VerificationFilter } from "./filterState";
import { DEFAULT_COLLECTIONS, loadSavedState, persistSavedState, suggestedCollection, type SavedState } from "./savedStore";
import { TOAST_EVENT, showAppToast } from "./moderation";
import { matchesPlaceFilters, matchesVerificationFilter } from "./placeMatch";
import { tapHaptic } from "./haptics";
import { FilterSheet } from "./components/FilterSheet";
import { isOwnerAccount } from "./owner";
import {
  loadVerificationRequests,
  loadVerifiedIds,
  markVerified,
  mergeVerificationState,
  pendingPlaceIds,
  saveVerifiedIds,
  setLocalPlaceVerified,
  addLocalVerificationRequest,
  resolveLocalVerificationRequest,
  type VerificationRequest,
} from "./verifiedStore";
import type { AccountUser, AppTab, CategoryId, MapBounds, MapPlace, Place, PlaceCounts, RadiusMiles, SortMode, ViewMode } from "./types";

const TOKEN_KEY = "real-food-verified-token";
const EMPTY_COUNTS: PlaceCounts = {
  all: 0,
  organic: 0,
  seed_oil_free: 0,
  maybe: 0,
  raw_dairy: 0,
  farm: 0,
  organic_grocery: 0,
  farmers_market: 0,
  bakery: 0,
  refined_sugar_free: 0,
  grass_fed_meat: 0,
  grass_fed_beef: 0,
  pork: 0,
  chicken: 0,
  corn_soy_free: 0,
  game_meat: 0,
  multi_category: 0,
  rfv_verified: 0,
};

const RADIUS_OPTIONS: { id: RadiusMiles; label: string }[] = [
  { id: 5, label: "5 miles" },
  { id: 10, label: "10 miles" },
  { id: 25, label: "25 miles" },
  { id: 50, label: "50 miles" },
  { id: 100, label: "100 miles" },
  { id: 250, label: "250 miles" },
  { id: "nationwide", label: "Nationwide" },
];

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

function liveMatches(
  place: Place,
  category: CategoryId,
  query: string,
  includeMaybe: boolean,
  verifiedIds: Set<string>,
  locationTypes: string[],
  foodStandards: string[],
  verificationFilter: string,
) {
  if (category === "rfv_verified" && (verifiedIds.has(place.id) || place.rfvVerified)) {
    // Owner-verified places can appear even if the bundled record is not yet flagged.
  } else if (
    !matchesPlaceFilters(place, {
      category,
      includeMaybe,
      locationTypes,
      foodStandards,
      verificationFilter,
    })
  ) {
    return false;
  }
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [place.name, place.brand, place.venueType, place.city, place.region, place.country, place.address, place.notes, place.sourceLabel, ...(place.highlights || [])]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

export default function App() {
  const mobile = useIsMobile();
  const [tab, setTab] = useState<AppTab>("discover");
  const [feedPlaces, setFeedPlaces] = useState<Place[]>([]);
  const [mapPlaces, setMapPlaces] = useState<MapPlace[]>([]);
  const [mapClusters, setMapClusters] = useState<MapCluster[]>([]);
  const [mapZoom, setMapZoom] = useState(2.4);
  const [livePlaces, setLivePlaces] = useState<Place[]>([]);
  const [counts, setCounts] = useState<PlaceCounts>(EMPTY_COUNTS);
  const [feedTotal, setFeedTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const initialFilters = useMemo(() => loadMapFilters(), []);
  const [category, setCategory] = useState<CategoryId>(initialFilters.category);
  const [includeMaybe, setIncludeMaybe] = useState(initialFilters.includeUnverified);
  const [locationTypes, setLocationTypes] = useState(initialFilters.locationTypes);
  const [foodStandards, setFoodStandards] = useState(initialFilters.foodStandards);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [placeSearch, setPlaceSearch] = useState("");
  const [sort, setSort] = useState<SortMode>("featured");
  const [view, setView] = useState<ViewMode>("map");
  const [radius, setRadius] = useState<RadiusMiles>(initialFilters.radius);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>("collapsed");
  const [areaDirty, setAreaDirty] = useState(false);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapError, setMapError] = useState("");
  const [mapTotal, setMapTotal] = useState(0);
  const [mapHasBeenOpened, setMapHasBeenOpened] = useState(false);
  const searchedOnce = useRef(false);
  const viewBoundsRef = useRef<MapBounds | null>(null);
  const [verificationFilter, setVerificationFilter] = useState<VerificationFilter>(initialFilters.verificationFilter);
  const [feedReady, setFeedReady] = useState(false);
  const radiusTouched = useRef(false);
  const [selected, setSelected] = useState<Place | null>(null);
  const [preview, setPreview] = useState<Place | null>(null);
  const [savedState, setSavedState] = useState<SavedState>(loadSavedState);
  const [verifiedIds, setVerifiedIds] = useState<Set<string>>(() => new Set(loadVerifiedIds()));
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set(pendingPlaceIds()));
  const [pendingRequests, setPendingRequests] = useState<VerificationRequest[]>(() =>
    loadVerificationRequests().filter((request) => request.status === "pending"),
  );
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [prefs, setPrefs] = useState<FoodPreferences>(loadPreferences);
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [origin, setOrigin] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [status, setStatus] = useState("Loading Real Food Verified…");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [trendingOpen, setTrendingOpen] = useState(false);
  const [trendingFilter, setTrendingFilter] = useState<"all" | "snacks" | "restaurants" | "farms" | "groceries">("all");
  const [trendingSubmit, setTrendingSubmit] = useState(false);
  const [trendingRefresh, setTrendingRefresh] = useState(0);
  const [paywallIntent, setPaywallIntent] = useState<"spot" | "trending">("spot");
  const [resumeTrendingSubmit, setResumeTrendingSubmit] = useState(false);
  const [paywall, setPaywall] = useState(false);
  const [memberToken, setMemberToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [memberPlan, setMemberPlan] = useState<string | null>(null);
  const [memberTrialing, setMemberTrialing] = useState(false);
  const [memberTrialEndsAt, setMemberTrialEndsAt] = useState<string | null>(null);
  const [user, setUser] = useState<AccountUser | null>(null);
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInError, setSignInError] = useState("");
  const [signInBusy, setSignInBusy] = useState(false);
  const [accountReady, setAccountReady] = useState(false);
  const hydratingAccount = useRef(false);
  const [flyTo, setFlyTo] = useState<{ lat: number; lon: number; zoom?: number; token: number; offsetY?: number } | null>(null);
  const feedRef = useRef<HTMLElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingMore = useRef(false);
  const isMember = Boolean(memberPlan);
  const isOwner = isOwnerAccount(user);
  const googleReady = canUseGoogleSignIn() || (Boolean(authConfig?.googleReady) && Boolean(window.__RFV_HAS_API__) && !isNativeAppShell());
  const originPoint = origin || userLocation;
  const saved = useMemo(() => new Set(savedState.ids), [savedState.ids]);
  const verifiedIdList = useMemo(() => [...verifiedIds], [verifiedIds]);
  const radiusMiles = radius === "nationwide" ? null : radius;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    fetchAuthConfig()
      .then(setAuthConfig)
      .catch(() => setAuthConfig({ googleReady: false, demoFallback: false, callbackUrl: "", env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] }));
    const params = new URLSearchParams(window.location.search);
    if (params.get("authError")) setSignInError(params.get("authError") || "Google sign-in failed.");
    if (params.get("signedIn") || params.get("auth") || params.get("authError")) {
      window.history.replaceState({}, "", window.location.pathname);
    }
    clearLegacyAccount();
    const onToast = (event: Event) => {
      const message = (event as CustomEvent<string>).detail;
      if (message) setToast(message);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    void hydrateAccount();
    void refreshVerifications();
    if (!isNativeAppShell()) void loadGoogleScript().catch(() => undefined);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    void refreshVerifications();
  }, [user?.email]);

  useEffect(() => {
    if (!isNativeIOS()) return;
    void syncNativePlusEntitlement().then((sub) => {
      if (!sub) return;
      setMemberToken(sub.token);
      setMemberPlan(sub.plan);
      setMemberTrialing(sub.status === "trialing");
      setMemberTrialEndsAt(sub.trialEndsAt);
    });
  }, []);

  useEffect(() => {
    if (user) return;
    if (!memberToken) {
      setMemberPlan(null);
      setMemberTrialing(false);
      setMemberTrialEndsAt(null);
      return;
    }
    fetchBillingStatus(memberToken)
      .then((status) => {
        if (status.active) {
          setMemberPlan(status.plan);
          setMemberTrialing(Boolean(status.trialing));
          setMemberTrialEndsAt(status.trialEndsAt || null);
        } else {
          localStorage.removeItem(TOKEN_KEY);
          setMemberToken(null);
          setMemberPlan(null);
          setMemberTrialing(false);
          setMemberTrialEndsAt(null);
        }
      })
      .catch(() => undefined);
  }, [memberToken, user]);

  useEffect(() => {
    persistSavedState(savedState);
    if (!user || !accountReady || hydratingAccount.current) return;
    const timer = window.setTimeout(() => {
      void saveAccountSaved(savedState).catch(() => undefined);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [savedState, user, accountReady]);

  useEffect(() => {
    savePreferences(prefs);
    if (!user || !accountReady || hydratingAccount.current) return;
    const timer = window.setTimeout(() => {
      void saveAccountPreferences(prefs).catch(() => undefined);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [prefs, user, accountReady]);

  useEffect(() => {
    if (mobile && view === "split") setView("map");
  }, [mobile, view]);

  useEffect(() => {
    if (!navigator.geolocation || !navigator.permissions?.query) return;
    let cancelled = false;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((result) => {
        if (cancelled || result.state !== "granted") return;
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (cancelled) return;
            const lat = pos.coords.latitude;
            const lon = pos.coords.longitude;
            setUserLocation({ lat, lon });
            void runDiscover(lat, lon, "Near you");
          },
          () => undefined,
          { enableHighAccuracy: true, timeout: 12000 },
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (tab === "map") setMapHasBeenOpened(true);
  }, [tab]);

  useEffect(() => {
    saveMapFilters({
      includeUnverified: includeMaybe,
      radius,
      category,
      locationTypes,
      foodStandards,
      verificationFilter,
    });
  }, [includeMaybe, radius, category, locationTypes, foodStandards, verificationFilter]);

  useEffect(() => {
    if (!feedReady || !originPoint || radius === "nationwide" || feedTotal > 0) return;
    const wider = nextWiderRadius(radius);
    if (wider === radius) return;
    setRadius(wider);
    setStatus(
      wider === "nationwide"
        ? "No spots were inside that mile radius, so the full directory is showing."
        : `No spots were inside ${radius} miles, so the search widened to ${wider} miles.`,
    );
  }, [feedReady, feedTotal, originPoint, radius]);

  useEffect(() => {
    if (!resumeTrendingSubmit || !user || !accountReady) return;
    setResumeTrendingSubmit(false);
    if (isMember) setTrendingSubmit(true);
    else {
      setPaywallIntent("trending");
      setPaywall(true);
    }
  }, [resumeTrendingSubmit, user, accountReady, isMember]);

  const queryBase = useMemo(
    () => ({
      q: debouncedQuery,
      category,
      includeMaybe,
      locationTypes,
      foodStandards,
      verificationFilter,
      sort,
      lat: originPoint?.lat,
      lon: originPoint?.lon,
      radiusMiles,
      verifiedIds: verifiedIdList,
    }),
    [debouncedQuery, category, includeMaybe, locationTypes, foodStandards, verificationFilter, sort, originPoint, radiusMiles, verifiedIdList],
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
        setFeedReady(true);
        setStatus(`${result.counts.all.toLocaleString()} ${result.counts.all === 1 ? "spot" : "spots"} on the Real Food Verified map`);
      })
      .catch(() => {
        if (!cancelled) {
          setFeedReady(false);
          setStatus("Could not load places. Refresh to try again.");
        }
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
    if (!bounds || tab !== "map") return;
    let cancelled = false;
    setMapLoading(true);
    const timer = window.setTimeout(() => {
      fetchMapPlaces({ ...queryBase, bounds, zoom: mapZoom })
        .then((result) => {
          if (cancelled) return;
          setMapPlaces([...new Map(result.places.map((place) => [place.id, place])).values()]);
          setMapClusters(result.clusters || []);
          setMapTotal(result.total);
          setMapError("");
        })
        .catch(() => {
          if (!cancelled) setMapError("Could not load spots for this map view.");
        })
        .finally(() => {
          if (!cancelled) setMapLoading(false);
        });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bounds, mapZoom, queryBase, tab]);

  useEffect(() => {
    if (!viewBoundsRef.current) return;
    setBounds(viewBoundsRef.current);
    setAreaDirty(false);
  }, [queryBase]);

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
      { root: null, rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, feedPlaces.length, view, tab]);

  const visibleLive = useMemo(() => {
    return livePlaces
      .filter((place) => liveMatches(place, category, debouncedQuery, includeMaybe, verifiedIds, locationTypes, foodStandards, verificationFilter))
      .map((place) =>
        markVerified(
          {
            ...place,
            distanceKm: originPoint ? haversineKm(originPoint.lat, originPoint.lon, place.lat, place.lon) : undefined,
          },
          verifiedIds,
          pendingIds,
        ),
      )
      .filter((place) => radiusMiles == null || place.distanceKm == null || place.distanceKm <= radiusMiles * 1.60934);
  }, [livePlaces, category, debouncedQuery, includeMaybe, locationTypes, foodStandards, verificationFilter, originPoint, radiusMiles, verifiedIds, pendingIds]);

  const visibleFeed = useMemo(() => {
    const byId = new Map<string, Place>();
    for (const place of [...visibleLive, ...feedPlaces]) byId.set(place.id, place);
    return [...byId.values()]
      .map((place) => markVerified(place, verifiedIds, pendingIds))
      .filter((place) => matchesVerificationFilter(place, verificationFilter));
  }, [visibleLive, feedPlaces, verifiedIds, pendingIds, verificationFilter]);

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
    return [...byId.values()]
      .map((place) => markVerified(place, verifiedIds, pendingIds))
      .filter((place) => matchesVerificationFilter(place, verificationFilter));
  }, [mapPlaces, visibleLive, bounds, verifiedIds, pendingIds, verificationFilter]);

  const activeLabel = CATEGORIES.find((c) => c.id === category)?.label ?? "All";

  async function openPlace(place: MapPlace | Place, openDetail = false) {
    const complete = "highlights" in place && "notes" in place;
    try {
      const full = complete ? (place as Place) : await fetchPlace(place.id);
      const next = markVerified(
        {
          ...full,
          distanceKm: place.distanceKm ?? (originPoint
            ? haversineKm(originPoint.lat, originPoint.lon, full.lat, full.lon)
            : bounds
              ? haversineKm((bounds.north + bounds.south) / 2, (bounds.east + bounds.west) / 2, full.lat, full.lon)
              : full.distanceKm),
        },
        verifiedIds,
        pendingIds,
      );
      if (!openDetail && tab === "map" && view !== "feed") setPreview(next);
      else setSelected(next);
    } catch {
      setStatus("Could not open that spot.");
    }
  }

  function zoomForNearestMiles(distanceKm?: number) {
    if (distanceKm == null || !Number.isFinite(distanceKm)) return 4;
    const miles = distanceKm / 1.60934;
    if (miles <= 25) return 10;
    if (miles <= 50) return 8;
    if (miles <= 100) return 7;
    if (miles <= 250) return 6;
    return 5;
  }

  async function runDiscover(lat: number, lon: number, label: string, zoom = 10, nearest = true) {
    setBusy(true);
    let nextZoom = zoom;
    if (nearest) {
      let nextLabel = label;
      try {
        const nearby = await fetchFeed({
          lat,
          lon,
          sort: "nearest",
          includeMaybe: true,
          page: 1,
          pageSize: 1,
        });
        const place = nearby.places[0];
        if (label === "Near you" && place?.city) nextLabel = [place.city, regionName(place.region)].filter(Boolean).join(", ");
        if (zoom >= 10) nextZoom = zoomForNearestMiles(place?.distanceKm);
      } catch {
        nextLabel = label;
      }
      setOrigin({ lat, lon, label: nextLabel });
    } else setOrigin(null);
    setFlyTo({ lat, lon, zoom: nextZoom, token: Date.now() });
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

  async function searchLocation(q: string) {
    setBusy(true);
    setStatus(`Searching for ${q}…`);
    try {
      const results = await searchPlaces(q);
      if (!results.length) {
        setQuery(q);
        setTab("map");
        setStatus(`No map match for “${q}”. Showing name matches instead.`);
        return;
      }
      const hit = results[0];
      const countrySearch = !hit.city || hit.label.toLowerCase() === hit.country.toLowerCase();
      await runDiscover(hit.lat, hit.lon, hit.label, countrySearch ? 4 : 11, !countrySearch);
      setTab("map");
    } catch {
      setQuery(q);
      setTab("map");
      setStatus("City search is unavailable right now. Showing name matches.");
    } finally {
      setBusy(false);
    }
  }

  async function onCitySearch(e: FormEvent) {
    e.preventDefault();
    const q = placeSearch.trim();
    if (!q) return;
    await searchLocation(q);
  }

  function toggleSave(place: Place | string | { id: string; name?: string; categories?: string[] }) {
    const id = typeof place === "string" ? place : place.id;
    const categories = typeof place === "string" ? [] : place.categories || [];
    setSavedState((prev) => {
      const ids = prev.ids.includes(id) ? prev.ids.filter((item) => item !== id) : [...prev.ids, id];
      const collections = { ...prev.collections };
      if (!prev.ids.includes(id)) {
        const name = suggestedCollection(categories, typeof place === "string" ? "" : place.name || "");
        collections[name] = [...new Set([...(collections[name] || []), id])];
      } else {
        for (const name of Object.keys(collections)) {
          collections[name] = collections[name].filter((item) => item !== id);
        }
      }
      return { ids, collections };
    });
  }

  function applyVerificationState(verified: string[], requests: VerificationRequest[]) {
    const nextVerified = [...new Set(verified)];
    const pending = requests.filter((request) => request.status === "pending");
    saveVerifiedIds(nextVerified);
    setVerifiedIds(new Set(nextVerified));
    setPendingRequests(pending);
    setPendingIds(new Set(pending.map((request) => request.placeId)));
  }

  async function refreshVerifications() {
    try {
      const remote = await fetchVerifications();
      const requests = isOwnerAccount(user) ? remote.requests || [] : loadVerificationRequests();
      if (isOwnerAccount(user)) mergeVerificationState({ requests });
      applyVerificationState(remote.verifiedIds || [], requests);
    } catch {
      applyVerificationState(loadVerifiedIds(), loadVerificationRequests());
    }
  }

  function patchPlaceVerification(placeId: string, verified: boolean, pending = false) {
    const apply = <T extends { id: string; rfvVerified?: boolean; verificationStatus?: string }>(row: T): T =>
      row.id === placeId
        ? { ...row, rfvVerified: verified, verificationStatus: verified ? "verified" : pending ? "pending" : "" }
        : row;
    setFeedPlaces((rows) => rows.map(apply));
    setMapPlaces((rows) => rows.map(apply));
    setLivePlaces((rows) => rows.map(apply));
    setSelected((current) => (current ? apply(current) : current));
    setPreview((current) => (current ? apply(current) : current));
  }

  async function toggleVerified(place: Place) {
    if (!isOwner) return;
    const nextVerified = !(verifiedIds.has(place.id) || place.rfvVerified);
    setVerificationBusy(true);
    try {
      const verified = setLocalPlaceVerified(place.id, nextVerified);
      applyVerificationState(verified, loadVerificationRequests());
      patchPlaceVerification(place.id, nextVerified);
      try {
        const remote = await setPlaceVerified(place.id, nextVerified);
        applyVerificationState(remote.verifiedIds, loadVerificationRequests());
      } catch {
        // Local owner verification still applies on this device when the API is unavailable.
      }
      setStatus(nextVerified ? `${place.name} now has the platinum VERIFIED plate.` : `Verification removed from ${place.name}.`);
    } finally {
      setVerificationBusy(false);
    }
  }

  async function requestVerification(place: Place) {
    if (!user) {
      openSignIn();
      return;
    }
    if (place.rfvVerified || place.verificationStatus === "pending") return;
    setVerificationBusy(true);
    try {
      addLocalVerificationRequest({
        placeId: place.id,
        placeName: place.name,
        city: place.city,
        region: place.region,
        requestedBy: user.name,
        requestedEmail: user.email,
      });
      applyVerificationState(loadVerifiedIds(), loadVerificationRequests());
      patchPlaceVerification(place.id, false, true);
      try {
        await requestPlaceVerification(place.id);
      } catch {
        // The local queue still holds the request when the API is unavailable.
      }
      setStatus(`${place.name} is Pending Review.`);
    } finally {
      setVerificationBusy(false);
    }
  }

  async function approveRequest(request: VerificationRequest) {
    if (!isOwner) return;
    resolveLocalVerificationRequest(request.id, "approved");
    applyVerificationState(loadVerifiedIds(), loadVerificationRequests());
    patchPlaceVerification(request.placeId, true);
    try {
      const remote = await resolveVerificationRequest(request.id, "approve");
      applyVerificationState(remote.verifiedIds || loadVerifiedIds(), remote.requests || []);
    } catch {
      // Local approval remains on this device when the API is unavailable.
    }
  }

  async function rejectRequest(request: VerificationRequest) {
    if (!isOwner) return;
    resolveLocalVerificationRequest(request.id, "rejected");
    applyVerificationState(loadVerifiedIds(), loadVerificationRequests());
    patchPlaceVerification(request.placeId, false, false);
    try {
      const remote = await resolveVerificationRequest(request.id, "reject");
      applyVerificationState(loadVerifiedIds(), remote.requests || []);
    } catch {
      // Local rejection remains on this device when the API is unavailable.
    }
  }

  function createCollection(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSavedState((prev) => {
      if (prev.collections[trimmed]) return prev;
      return { ...prev, collections: { ...prev.collections, [trimmed]: [] } };
    });
  }

  function renameCollection(from: string, to: string) {
    const trimmed = to.trim();
    if (!trimmed || from === trimmed) return;
    setSavedState((prev) => {
      if (!prev.collections[from] || prev.collections[trimmed]) return prev;
      const collections = { ...prev.collections };
      collections[trimmed] = collections[from];
      delete collections[from];
      return { ...prev, collections };
    });
  }

  function deleteCollection(name: string) {
    setSavedState((prev) => {
      const collections = { ...prev.collections };
      delete collections[name];
      return { ...prev, collections };
    });
  }

  function assignCollection(placeId: string, collection: string) {
    setSavedState((prev) => {
      const collections = { ...prev.collections };
      for (const name of Object.keys(collections)) {
        collections[name] = collections[name].filter((id) => id !== placeId);
      }
      if (collection) collections[collection] = [...(collections[collection] || []), placeId];
      return { ...prev, collections };
    });
  }

  function requestAddSpot() {
    if (!user) {
      setSignInOpen(true);
      return;
    }
    if (isMember) setAdding(true);
    else {
      setPaywallIntent("spot");
      setPaywall(true);
    }
  }

  async function hydrateAccount() {
    hydratingAccount.current = true;
    try {
      if (isNativeIOS()) await syncNativePlusEntitlement();
      const account = await fetchAccount();
      if (!account.user) {
        setUser(null);
        setAccountReady(true);
        return;
      }
      const migrated = await migrateAccount(loadSavedState(), loadPreferences());
      const nextSaved = {
        ids: migrated.saved.ids,
        collections: { ...loadSavedState().collections, ...migrated.saved.collections },
      };
      const nextPrefs = migrated.preferences
        ? { ...loadPreferences(), ...migrated.preferences, onboarded: true }
        : loadPreferences();
      setUser(account.user);
      setSavedState(nextSaved);
      setPrefs(nextPrefs);
      setMemberPlan(migrated.subscription?.active ? migrated.subscription.plan : null);
      setMemberTrialing(Boolean(migrated.subscription?.active && migrated.subscription.trialing));
      setMemberTrialEndsAt(migrated.subscription?.active ? migrated.subscription.trialEndsAt || null : null);
      setAccountReady(true);
      setStatus(`Signed in as ${account.user.name}.`);
      await saveAccountSaved(nextSaved);
      await saveAccountPreferences(nextPrefs);
    } catch {
      setAccountReady(true);
    } finally {
      window.setTimeout(() => {
        hydratingAccount.current = false;
      }, 400);
    }
  }

  function openSignIn() {
    setSignInError("");
    setSignInOpen(true);
  }

  async function finishGoogleSignIn(googleUser: LocalAccountUser) {
    await startLocalGoogleSignIn(googleUser);
    setSignInOpen(false);
    await hydrateAccount();
    await refreshVerifications();
  }

  async function finishAppleSignIn(appleUser: LocalAccountUser) {
    await startLocalAccountSignIn(appleUser);
    setSignInOpen(false);
    await hydrateAccount();
    await refreshVerifications();
    if (isNativeIOS()) {
      const sub = await syncNativePlusEntitlement();
      if (sub) {
        setMemberToken(sub.token);
        setMemberPlan(sub.plan);
        setMemberTrialing(sub.status === "trialing");
        setMemberTrialEndsAt(sub.trialEndsAt);
      }
    }
  }

  async function continueWithGoogle() {
    setSignInBusy(true);
    setSignInError("");
    try {
      if (canUseGoogleSignIn()) {
        const pending = signInWithGoogle();
        await finishGoogleSignIn(await pending);
        return;
      }
      const config = authConfig || (await fetchAuthConfig());
      setAuthConfig(config);
      if (config.googleReady && window.__RFV_HAS_API__ && !isNativeAppShell()) {
        window.location.href = apiUrl("/api/auth/google");
        return;
      }
      setSignInError("Google sign-in could not start. Try again.");
    } catch (err) {
      setSignInError(err instanceof Error ? err.message : "Google sign-in failed. Try again.");
    } finally {
      setSignInBusy(false);
    }
  }

  async function signOut() {
    try {
      await logoutAccount();
    } catch {
      // Local sign-out should still clear the visible account.
    }
    setUser(null);
    setMemberPlan(null);
    setMemberTrialing(false);
    setMemberTrialEndsAt(null);
    setAdding(false);
    setStatus("Signed out. Browsing stays open, and saved spots remain on this device.");
  }

  async function deleteAccount() {
    try {
      await deleteLocalAccount();
    } catch {
      // Local deletion should still clear the visible account.
    }
    localStorage.removeItem(TOKEN_KEY);
    const emptyCollections = Object.fromEntries(DEFAULT_COLLECTIONS.map((name) => [name, [] as string[]]));
    setSavedState({ ids: [], collections: emptyCollections });
    setPrefs({ ...DEFAULT_PREFERENCES, onboarded: true });
    setFeedPlaces((rows) => rows.filter((place) => place.source !== "community"));
    setMapPlaces((rows) => rows.filter((place) => !String(place.id).startsWith("community-")));
    setSelected((place) => (place?.source === "community" ? null : place));
    setUser(null);
    setMemberToken(null);
    setMemberPlan(null);
    setMemberTrialing(false);
    setMemberTrialEndsAt(null);
    setAdding(false);
    setPaywall(false);
    setSignInOpen(false);
    setTab("profile");
    setStatus("Account deleted. You are signed out.");
    showAppToast("Account deleted. You are signed out.");
  }

  async function endMembership() {
    if (!user && !memberToken) return;
    try {
      await cancelDemoSubscription(memberToken);
    } catch {
      // Preview cancel should still clear the local session.
    }
    localStorage.removeItem(TOKEN_KEY);
    setMemberToken(null);
    setMemberPlan(null);
    setMemberTrialing(false);
    setMemberTrialEndsAt(null);
    setAdding(false);
    setStatus("Trial or subscription canceled. You will not be charged. Adding a spot now opens the membership screen.");
  }

  function showOnMap(place: Place) {
    setSelected(null);
    setPreview(markVerified(place, verifiedIds, pendingIds));
    setTab("map");
    setView(mobile ? "map" : "split");
    setFlyTo({ lat: place.lat, lon: place.lon, zoom: 15, token: Date.now() });
  }

  function openCategory(next: CategoryId) {
    const mapped = categoryToFilters(next);
    setCategory(mapped.category);
    setLocationTypes(mapped.locationTypes);
    setFoodStandards(mapped.foodStandards);
    setTab("map");
    setView(mobile ? "map" : "split");
  }

  function applyFilters(next: MapFilterState) {
    setIncludeMaybe(next.includeUnverified);
    setRadius(next.radius);
    setCategory(next.category);
    setLocationTypes(next.locationTypes);
    setFoodStandards(next.foodStandards);
    setVerificationFilter(next.verificationFilter);
    setFiltersOpen(false);
    tapHaptic();
  }

  function resetFilters() {
    applyFilters({
      includeUnverified: true,
      radius: "nationwide",
      category: "all",
      locationTypes: [],
      foodStandards: [],
      verificationFilter: "all",
    });
  }

  function changeRadius(next: RadiusMiles) {
    if (next !== "nationwide" && !originPoint) {
      setStatus("Choose Near Me or search a city before using a mile radius.");
      locateMe();
      return;
    }
    radiusTouched.current = true;
    setRadius(next);
  }

  function exploreNearMe() {
    setTab("map");
    setView(mobile ? "map" : "split");
    if (originPoint) {
      setFlyTo({ lat: originPoint.lat, lon: originPoint.lon, zoom: 10, token: Date.now() });
      return;
    }
    locateMe();
  }

  const showMap = view === "map" || view === "split";
  const showFeed = view === "feed" || view === "split";
  const filterCount = activeFilterCount({
    includeUnverified: includeMaybe,
    radius,
    category,
    locationTypes,
    foodStandards,
    verificationFilter,
  });
  const resultCount = filterCount > 0 || category !== "all" ? feedTotal : counts.all;
  const locationLabel = origin?.label || (userLocation ? "Near you" : "Set location");
  const distanceOrigin = originPoint || (bounds ? { lat: (bounds.north + bounds.south) / 2, lon: (bounds.east + bounds.west) / 2 } : null);
  const sheetPlaces = useMemo(() => {
    const byId = new Map<string, MapPlace>();
    for (const place of visibleMap) byId.set(place.id, place);
    return [...byId.values()]
      .map((place) =>
        markVerified(
          {
            ...place,
            distanceKm: distanceOrigin ? haversineKm(distanceOrigin.lat, distanceOrigin.lon, place.lat, place.lon) : place.distanceKm,
          },
          verifiedIds,
          pendingIds,
        ),
      )
      .sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) || a.name.localeCompare(b.name));
  }, [visibleMap, distanceOrigin, verifiedIds, pendingIds]);
  const nearbyPlaces = useMemo(
    () => (preview ? sheetPlaces.filter((place) => place.id !== preview.id) : sheetPlaces),
    [sheetPlaces, preview],
  );
  const spotsInView = mapTotal || sheetPlaces.length + mapClusters.reduce((sum, cluster) => sum + cluster.count, 0);
  const sheetCountLabel =
    radius !== "nationwide"
      ? `${spotsInView.toLocaleString()} ${spotsInView === 1 ? "spot" : "spots"} within ${radius} miles`
      : originPoint
        ? `${spotsInView.toLocaleString()} ${spotsInView === 1 ? "spot" : "spots"} in view`
        : `${spotsInView.toLocaleString()} ${spotsInView === 1 ? "spot" : "spots"} nationwide`;

  useEffect(() => {
    if (!preview || areaDirty || mapLoading) return;
    if (visibleMap.length > 0 && !visibleMap.some((place) => place.id === preview.id)) {
      setPreview(null);
    }
  }, [preview, visibleMap, areaDirty, mapLoading, queryBase]);

  function focusSheetPlace(place: MapPlace) {
    setPreview(
      markVerified(
        {
          ...(place as Place),
          distanceKm: distanceOrigin ? haversineKm(distanceOrigin.lat, distanceOrigin.lon, place.lat, place.lon) : place.distanceKm,
        },
        verifiedIds,
        pendingIds,
      ),
    );
    setSheetSnap("half");
    setFlyTo({
      lat: place.lat,
      lon: place.lon,
      zoom: Math.max(mapZoom, 13),
      token: Date.now(),
      offsetY: mobile ? 180 : 0,
    });
  }

  return (
    <div className={`app tab-${tab} view-${view} ${mobile ? "is-mobile" : "is-desktop"}`}>
      <div className="status-safe-area" aria-hidden="true" />
      {toast ? (
        <div className="app-toast" role="status">
          {toast}
        </div>
      ) : null}
      <header className={`topbar ${tab === "discover" && !trendingOpen ? "" : "is-secondary"}`}>
        <div className="brand">
          {tab === "discover" && !trendingOpen ? <LogoSlot compact={mobile} /> : null}
          <div>
            {tab === "discover" && !trendingOpen ? <p className="brand-kicker">Real Food. Real Transparency.</p> : null}
            <h1>
              {tab === "discover" && !trendingOpen
                ? "Real Food Verified"
                : trendingOpen
                  ? "Products"
                  : tab === "map"
                    ? "Map"
                    : tab === "scan"
                      ? "Scanner"
                      : tab === "saved"
                        ? "Your Collection"
                        : "Profile"}
            </h1>
          </div>
        </div>
        {!mobile && (
          <nav className="desktop-nav" aria-label="Primary">
            {(["discover", "map", "scan", "saved", "profile"] as AppTab[]).map((item) => (
              <button
                key={item}
                type="button"
                className={tab === item ? "is-active" : ""}
                onClick={() => {
                  setTrendingOpen(false);
                  setTab(item);
                }}
              >
                {item[0].toUpperCase() + item.slice(1)}
              </button>
            ))}
          </nav>
        )}
        <div className="top-actions">
          <button type="button" className="btn btn-primary" onClick={locateMe} disabled={busy}>
            Near Me
          </button>
          <button type="button" className="btn btn-secondary" onClick={requestAddSpot}>
            Add a Spot
          </button>
        </div>
      </header>

      <div className="tab-panel" hidden={!(tab === "discover" && !trendingOpen)}>
        <DiscoverScreen
          locationLabel={locationLabel}
          origin={originPoint}
          prefs={prefs}
          radius={radius}
          accountName={user?.name}
          onSearchCity={(value) => void searchLocation(value)}
          onLocate={locateMe}
          onRadius={changeRadius}
          onExploreNearMe={exploreNearMe}
          onOpenCategory={openCategory}
          verifiedIds={verifiedIds}
          onOpenPlace={(place) => void openPlace(place)}
          onOpenTrending={(filter = "all") => {
            setTrendingFilter(filter);
            setTrendingOpen(true);
          }}
          onOpenProfile={() => setTab("profile")}
          onSeeAllNearby={() => {
            setTab("map");
            setView(mobile ? "map" : "split");
            setSheetSnap("full");
          }}
          savedIds={saved}
          onToggleSaveProduct={(product) => toggleSave({ id: product.id, name: product.name, categories: ["product"] })}
        />
      </div>

      {tab === "discover" && trendingOpen && (
        <NewTrendingScreen
          key={`${trendingFilter}-${trendingRefresh}`}
          initialFilter={trendingFilter}
          savedIds={saved}
          verifiedIds={verifiedIds}
          onBack={() => setTrendingOpen(false)}
          onOpenPlace={(place) => void openPlace(place)}
          onShowMap={showOnMap}
          onToggleSavePlace={(place) => toggleSave(place)}
          onToggleSaveProduct={(product) => toggleSave({ id: product.id, name: product.name, categories: ["product"] })}
          reviewerName={user?.name}
          onSubmit={() => {
            if (!user) {
              setResumeTrendingSubmit(true);
              setSignInOpen(true);
            } else if (!isMember) {
              setPaywallIntent("trending");
              setPaywall(true);
            } else setTrendingSubmit(true);
          }}
        />
      )}

      <div className="tab-panel" hidden={tab !== "map"}>
          {!mobile && <CategorySwitcher value={category} counts={counts} onChange={openCategory} />}
          {!mobile && (
            <div className="toolbar">
              <form className="city-search" onSubmit={onCitySearch}>
                <label className="sr-only" htmlFor="city-search">
                  Search a city or country
                </label>
                <input
                  id="city-search"
                  value={placeSearch}
                  onChange={(e) => setPlaceSearch(e.target.value)}
                  placeholder="Find real food near you"
                />
                <button type="submit" className="btn btn-secondary" disabled={busy}>
                  Search
                </button>
              </form>
              <label className="feed-search">
                <span className="sr-only">Filter places</span>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search names, cities, fats, markets…" />
              </label>
              <label className="sort radius-picker">
                Radius
                <select value={String(radius)} onChange={(e) => changeRadius(e.target.value === "nationwide" ? "nationwide" : (Number(e.target.value) as RadiusMiles))}>
                  {RADIUS_OPTIONS.map((option) => (
                    <option key={String(option.id)} value={String(option.id)}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="maybe-toggle">
                <input type="checkbox" checked={includeMaybe} onChange={(e) => setIncludeMaybe(e.target.checked)} />
                Include unverified locations
              </label>
              <p className="result-count">
                {resultCount.toLocaleString()} {activeLabel === "All" ? "spots" : activeLabel.toLowerCase()}
                {origin ? ` · ${origin.label}` : ""}
                {radius !== "nationwide" ? ` · within ${radius} miles` : ""}
                {feedTotal !== resultCount ? ` · ${feedTotal.toLocaleString()} in this list` : ""}
              </p>
            </div>
          )}
          <p className="sr-only" role="status">
            {busy ? "Working…" : status}
          </p>
          <main className={`stage ${mobile ? "map-stage-full" : ""}`}>
            {showMap && (
              <section className={`map-pane ${mobile ? `sheet-${sheetSnap}` : ""}`}>
                {mobile && (
                  <div className="map-float-bar">
                    <label className="map-float-search">
                      <Search size={16} aria-hidden="true" />
                      <span className="sr-only">Search the map</span>
                      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search restaurants, farms, products" />
                    </label>
                    <button type="button" className="btn btn-secondary map-filter-btn" onClick={() => setFiltersOpen(true)}>
                      <ListFilter size={16} aria-hidden="true" />
                      Filters
                      {filterCount > 0 ? <span className="filter-count-badge">{filterCount}</span> : null}
                    </button>
                  </div>
                )}
                {(tab === "map" || mapHasBeenOpened) && (
                <MapView
                  places={visibleMap}
                  clusters={mapClusters}
                  selectedId={preview?.id ?? selected?.id ?? null}
                  category={category}
                  userLocation={userLocation}
                  flyTo={flyTo}
                  showSearchArea={areaDirty}
                  visible={tab === "map"}
                  onSelect={(place) => {
                    focusSheetPlace(place);
                    void openPlace(place);
                  }}
                  onBoundsChange={(nextBounds, zoom, meta) => {
                    viewBoundsRef.current = nextBounds;
                    setMapZoom(zoom);
                    if (!searchedOnce.current || !meta?.userMove) {
                      searchedOnce.current = true;
                      setBounds(nextBounds);
                      setAreaDirty(false);
                    } else {
                      setAreaDirty(true);
                    }
                  }}
                  onSearchArea={() => {
                    if (!viewBoundsRef.current) return;
                    setBounds(viewBoundsRef.current);
                    setAreaDirty(false);
                  }}
                  onLocate={locateMe}
                />
                )}
                {mapLoading && <p className="map-status-chip">Loading spots in view…</p>}
                {mapError && <p className="map-status-chip is-error">{mapError}</p>}
                {preview && !mobile && (
                  <article className="map-preview">
                    <button type="button" className="map-preview-main" onClick={() => void openPlace(preview, true)}>
                      <PlaceIcon kind={placeIconKind(preview, category)} size={30} />
                      <strong>{preview.name}</strong>
                      <span>{cityDistanceLine(preview)}</span>
                      <VerificationBadge place={preview} compact />
                    </button>
                    <a className="btn btn-primary" href={directionsHref(preview)} target="_blank" rel="noreferrer">
                      Directions
                    </a>
                    <button type="button" className="btn btn-ghost" onClick={() => toggleSave(preview)}>
                      {saved.has(preview.id) ? "Saved" : "Save"}
                    </button>
                    <button type="button" className="icon-btn" onClick={() => setPreview(null)} aria-label="Close preview">
                      ×
                    </button>
                  </article>
                )}
                {mobile && (
                  <MapBottomSheet
                    snap={sheetSnap}
                    onSnap={setSheetSnap}
                    countLabel={sheetCountLabel}
                  >
                    {preview && sheetSnap !== "collapsed" && (
                      <article className="map-pin-card">
                        {preview.photoUrl ? <img className="map-pin-photo" src={preview.photoUrl} alt="" /> : null}
                        <div className="map-pin-copy">
                          <PlaceIcon kind={placeIconKind(preview, category)} size={30} />
                          <strong>{preview.name}</strong>
                          <span>{cityDistanceLine(preview)}</span>
                          <VerificationBadge place={preview} />
                          <small>{foodStandardsSummary(preview)}</small>
                          {preview.lastVerified ? (
                            <small>Last verified {lastCheckedDate({ lastVerified: preview.lastVerified })}</small>
                          ) : null}
                        </div>
                        <div className="map-pin-actions">
                          <a className="btn btn-primary" href={directionsHref(preview)} target="_blank" rel="noreferrer">
                            <Navigation size={16} aria-hidden="true" />
                            Directions
                          </a>
                          <button type="button" className="btn btn-secondary" onClick={() => toggleSave(preview)}>
                            <Bookmark size={16} aria-hidden="true" />
                            {saved.has(preview.id) ? "Saved" : "Save"}
                          </button>
                          <button type="button" className="btn btn-ghost" onClick={() => void openPlace(preview, true)}>
                            View full details
                          </button>
                        </div>
                      </article>
                    )}
                    {sheetSnap !== "collapsed" && mapError && <p className="form-error">{mapError}</p>}
                    {sheetSnap !== "collapsed" && !mapLoading && nearbyPlaces.length === 0 && !preview && (
                      <div className="empty-feed">
                        <h2>No spots in this view</h2>
                        <p>Search this area, widen the radius, or reset filters to see the full directory.</p>
                        <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                          Reset Filters
                        </button>
                      </div>
                    )}
                    {sheetSnap === "half" && (
                      <div className="map-sheet-track">
                        {nearbyPlaces.slice(0, 12).map((place) => (
                          <article key={place.id} className={`map-sheet-card ${preview?.id === place.id ? "is-selected" : ""}`}>
                            <button type="button" onClick={() => focusSheetPlace(place)}>
                              <strong>{place.name}</strong>
                              <span>{cityDistanceLine(place)}</span>
                              <VerificationBadge place={place} compact />
                            </button>
                            <a className="btn btn-secondary" href={directionsHref(place)} target="_blank" rel="noreferrer">
                              Directions
                            </a>
                          </article>
                        ))}
                      </div>
                    )}
                    {sheetSnap === "full" && (
                      <div className="map-sheet-track is-list">
                        {nearbyPlaces.map((place) => (
                          <article key={place.id} className={`map-sheet-card ${preview?.id === place.id ? "is-selected" : ""}`}>
                            <button type="button" onClick={() => focusSheetPlace(place)}>
                              <strong>{place.name}</strong>
                              <span>{cityDistanceLine(place)}</span>
                              <VerificationBadge place={place} compact />
                            </button>
                            <a className="btn btn-secondary" href={directionsHref(place)} target="_blank" rel="noreferrer">
                              Directions
                            </a>
                          </article>
                        ))}
                      </div>
                    )}
                  </MapBottomSheet>
                )}
              </section>
            )}
            {showFeed && !mobile && (
              <section className="feed-pane" aria-label="Scroll-through places" ref={feedRef}>
                {visibleFeed.length === 0 ? (
                  <div className="empty-feed">
                    <h2>No spots in this view</h2>
                    <p>Try All, another category, a wider radius, or a city search.</p>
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
                        onToggleSave={() => toggleSave(place)}
                      />
                    ))}
                    {hasMore && <div ref={sentinelRef} className="feed-sentinel">Loading more spots…</div>}
                  </>
                )}
              </section>
            )}
          </main>
          <FilterSheet
            open={filtersOpen}
            value={{
              includeUnverified: includeMaybe,
              radius,
              category,
              locationTypes,
              foodStandards,
              verificationFilter,
            }}
            counts={counts}
            query={debouncedQuery}
            origin={originPoint}
            verifiedIds={verifiedIdList}
            onClose={() => setFiltersOpen(false)}
            onApply={applyFilters}
            onNeedLocation={() => {
              setStatus("Choose Near Me or search a city before using a mile radius.");
              locateMe();
            }}
          />
      </div>

      <div className="tab-panel" hidden={tab !== "scan"}>
        <ScanScreen prefs={prefs} />
      </div>
      <div className="tab-panel" hidden={tab !== "saved"}>
        <SavedScreen
          saved={savedState}
          signedIn={Boolean(user)}
          onSignIn={openSignIn}
          onOpenPlace={(place) => void openPlace(place)}
          onToggleSave={(place) => toggleSave(place)}
          onAssignCollection={assignCollection}
          onCreateCollection={createCollection}
          onRenameCollection={renameCollection}
          onDeleteCollection={deleteCollection}
          onStartExploring={() => {
            setTab("discover");
            setTrendingOpen(false);
          }}
          verifiedIds={verifiedIds}
        />
      </div>
      <div className="tab-panel" hidden={tab !== "profile"}>
        <ProfileScreen
          prefs={prefs}
          user={user}
          isMember={isMember}
          memberPlan={memberPlan}
          trialEndsAt={memberTrialEndsAt}
          trialing={memberTrialing}
          onChangePrefs={setPrefs}
          onSignIn={openSignIn}
          onSignOut={() => void signOut()}
          onDeleteAccount={() => void deleteAccount()}
          onSubscribe={() => (user ? setPaywall(true) : openSignIn())}
          onEndMembership={() => void endMembership()}
          onRestoredMembership={(token, plan, trialEndsAt) => {
            if (token) {
              localStorage.setItem(TOKEN_KEY, token);
              setMemberToken(token);
            }
            setMemberPlan(plan);
            setMemberTrialing(Boolean(trialEndsAt));
            setMemberTrialEndsAt(trialEndsAt || null);
            setStatus("Real Food Verified Plus was restored.");
          }}
          onAddSpot={requestAddSpot}
          pendingRequests={isOwner ? pendingRequests : []}
          onApproveRequest={(request) => void approveRequest(request)}
          onRejectRequest={(request) => void rejectRequest(request)}
          onOpenRequestPlace={(placeId) => void openPlace({ id: placeId } as Place)}
        />
      </div>

      {mobile && (
        <BottomNav
          tab={tab}
          onChange={(next) => {
            tapHaptic();
            setTrendingOpen(false);
            setTab(next);
          }}
        />
      )}

      {selected && (
        <ModalPortal>
          <button type="button" className="detail-backdrop" aria-label="Close details" onClick={() => setSelected(null)} />
        </ModalPortal>
      )}

      {selected && (
        <PlaceDetail
          place={selected}
          saved={saved.has(selected.id)}
          signedIn={Boolean(user)}
          accountName={user?.name}
          onSignIn={openSignIn}
          onClose={() => setSelected(null)}
          onToggleSave={() => toggleSave(selected)}
          onShowMap={() => showOnMap(selected)}
          isOwner={isOwner}
          verificationBusy={verificationBusy}
          onToggleVerified={() => void toggleVerified(selected)}
          onRequestVerification={() => void requestVerification(selected)}
        />
      )}

      {!prefs.onboarded && (
        <Onboarding
          prefs={prefs}
          onChange={setPrefs}
          onDone={() => setPrefs((current) => ({ ...current, onboarded: true }))}
          onSkip={() => setPrefs((current) => ({ ...current, onboarded: true }))}
        />
      )}

      {signInOpen && (
        <SignInModal
          googleReady={googleReady}
          error={signInError}
          busy={signInBusy}
          onClose={() => {
            setSignInOpen(false);
            setResumeTrendingSubmit(false);
          }}
          onContinue={() => void continueWithGoogle()}
          onGoogleUser={finishGoogleSignIn}
          onAppleUser={finishAppleSignIn}
        />
      )}

      {paywall && (
        <SubscriptionModal
          onClose={() => setPaywall(false)}
          onSubscribed={(token, plan, trialEndsAt) => {
            if (token) {
              localStorage.setItem(TOKEN_KEY, token);
              setMemberToken(token);
            }
            setMemberPlan(plan);
            setMemberTrialing(true);
            setMemberTrialEndsAt(trialEndsAt || null);
            setPaywall(false);
            if (paywallIntent === "trending") {
              setTrendingSubmit(true);
              setStatus("3-day free trial started. You can suggest a trending item or spot.");
            } else {
              setAdding(true);
              setStatus("3-day free trial started. You can add a restaurant or spot.");
            }
          }}
        />
      )}

      {trendingSubmit && (
        <SubmitTrendingModal
          token={memberToken || ""}
          onClose={() => setTrendingSubmit(false)}
          onSpot={() => {
            setTrendingSubmit(false);
            setAdding(true);
          }}
          onProduct={() => {
            setTrendingSubmit(false);
            setTrendingRefresh((value) => value + 1);
            setStatus("Trending product submitted.");
          }}
        />
      )}

      {adding && (user || memberToken) && (
        <AddSpotModal
          token={memberToken || ""}
          onClose={() => setAdding(false)}
          onCreated={(place) => {
            setFeedPlaces((prev) => [place, ...prev]);
            setAdding(false);
            setSelected(place);
            setFlyTo({ lat: place.lat, lon: place.lon, zoom: 13, token: Date.now() });
            void refreshVerifications();
            setStatus(
              place.verificationStatus === "pending"
                ? `${place.name} is on the map and Pending Review.`
                : `${place.name} is now on the map and in the scroll feed.`,
            );
          }}
        />
      )}
    </div>
  );
}
