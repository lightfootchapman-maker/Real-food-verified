import { useEffect, useRef } from "react";
import L from "leaflet";
import { MarkerClusterGroup, type MarkerCluster } from "leaflet.markercluster";
import { categoryColor } from "../categories";
import type { CategoryId, Place, PlaceCategory } from "../types";

type Props = {
  places: Place[];
  selectedId: string | null;
  category: CategoryId;
  userLocation: { lat: number; lon: number } | null;
  flyTo: { lat: number; lon: number; zoom?: number; token: number } | null;
  onSelect: (place: Place) => void;
};

function pinCategory(place: Place, filter: CategoryId): PlaceCategory {
  if (filter !== "all" && place.categories.includes(filter)) return filter;
  return place.categories[0] || "seed_oil_free";
}

function markerIcon(place: Place, filter: CategoryId, selected: boolean) {
  const cat = pinCategory(place, filter);
  const color = categoryColor(cat);
  return L.divIcon({
    className: "verified-pin-wrap",
    html: `<span class="verified-pin ${selected ? "is-selected" : ""}" style="--pin:${color}"></span>`,
    iconSize: [28, 36],
    iconAnchor: [14, 34],
  });
}

export function MapView({ places, selectedId, category, userLocation, flyTo, onSelect }: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<L.FeatureGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!rootRef.current || mapRef.current) return;
    const map = L.map(rootRef.current, {
      zoomControl: false,
      worldCopyJump: true,
      minZoom: 2,
    }).setView([20, 10], 2.4);

    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", {
      attribution: "Tiles &copy; Esri &mdash; Esri, USGS, NOAA",
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const cluster = new MarkerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 52,
      spiderfyOnMaxZoom: true,
      iconCreateFunction: (group: MarkerCluster) => {
        const count = group.getChildCount();
        return L.divIcon({
          className: "verified-cluster-wrap",
          html: `<span class="verified-cluster">${count}</span>`,
          iconSize: [42, 42],
        });
      },
    });
    const clusterLayer = cluster as unknown as L.FeatureGroup;
    clusterLayer.addTo(map);
    mapRef.current = map;
    clusterRef.current = clusterLayer;

    const resize = () => map.invalidateSize();
    const observer = new ResizeObserver(resize);
    observer.observe(rootRef.current);
    setTimeout(resize, 80);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      clusterRef.current = null;
    };
  }, []);

  useEffect(() => {
    const cluster = clusterRef.current;
    if (!cluster) return;
    cluster.clearLayers();
    for (const place of places) {
      const marker = L.marker([place.lat, place.lon], {
        icon: markerIcon(place, category, place.id === selectedId),
        title: place.name,
      });
      marker.on("click", () => onSelectRef.current(place));
      cluster.addLayer(marker);
    }
  }, [places, selectedId, category]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userLocation) {
      userMarkerRef.current = L.circleMarker([userLocation.lat, userLocation.lon], {
        radius: 9,
        color: "#2C1A12",
        weight: 2,
        fillColor: "#FAF4EC",
        fillOpacity: 1,
      }).addTo(map);
    }
  }, [userLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTo) return;
    map.flyTo([flyTo.lat, flyTo.lon], flyTo.zoom ?? 12, { duration: 1.15 });
  }, [flyTo]);

  return <div ref={rootRef} className="map-canvas" role="application" aria-label="World map of real food places" />;
}
