import { useEffect, useRef, useState } from "react";
import {
  APIProvider,
  Map,
  AdvancedMarker,
  Pin,
  useMap,
  type MapMouseEvent,
} from "@vis.gl/react-google-maps";
import type { Place, PlaceCategory } from "../types/chat";
import { PlaceDetailsPanel } from "./PlaceDetailsPanel";
import { useHomeBase } from "../hooks/useHomeBase";
import type { HomeBase } from "../types/homeBase";

interface Props {
  /** Real places the latest reply recommended (from Google Places). */
  places: Place[];
  onClear?: () => void;
}

const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? "";

const CATEGORY_STYLE: Record<
  PlaceCategory,
  { glyph: string; background: string; border: string }
> = {
  food: { glyph: "🍜", background: "#ef4444", border: "#b91c1c" },
  cafe: { glyph: "☕", background: "#a16207", border: "#713f12" },
  nightlife: { glyph: "🍸", background: "#7c3aed", border: "#5b21b6" },
  wellness: { glyph: "💆", background: "#14b8a6", border: "#0f766e" },
  sightseeing: { glyph: "📸", background: "#f59e0b", border: "#b45309" },
  activity: { glyph: "🎟️", background: "#22c55e", border: "#15803d" },
  shopping: { glyph: "🛍️", background: "#ec4899", border: "#be185d" },
  lodging: { glyph: "🏨", background: "#3b82f6", border: "#1d4ed8" },
  other: { glyph: "📍", background: "#6b7280", border: "#374151" },
};

function categoryStyle(category: string) {
  return CATEGORY_STYLE[category as PlaceCategory] ?? CATEGORY_STYLE.other;
}

function PlaceMarkers({
  places,
  selectedId,
  onSelect,
}: {
  places: Place[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const map = useMap();

  // Zoom to this reply's places whenever they change
  const fitKey = places.map((p) => p.place_id).join("|");
  useEffect(() => {
    if (!map || places.length === 0) return;
    if (places.length === 1) {
      map.setCenter({ lat: places[0].lat, lng: places[0].lng });
      map.setZoom(15);
    } else {
      const bounds = new google.maps.LatLngBounds();
      places.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
      map.fitBounds(bounds, 60);
    }
    // fitKey stands in for places: refit only when the set of pins changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);

  return (
    <>
      {places.map((place) => {
        const style = categoryStyle(place.category);
        const selected = place.place_id === selectedId;
        return (
          <AdvancedMarker
            key={place.place_id}
            position={{ lat: place.lat, lng: place.lng }}
            onClick={() => onSelect(place.place_id)}
            title={place.name}
            zIndex={selected ? 20 : 10}
          >
            <Pin
              background={style.background}
              borderColor={selected ? "#111827" : style.border}
              glyph={style.glyph}
              scale={selected ? 1.4 : 1.15}
            />
          </AdvancedMarker>
        );
      })}
    </>
  );
}

/** A place the user clicked on the map itself; details load from its id. */
function exploredPlace(placeId: string, lat: number, lng: number): Place {
  return {
    place_id: placeId,
    name: "",
    address: "",
    lat,
    lng,
    rating: null,
    user_rating_count: null,
    price_level: "",
    maps_url: "",
    type_label: "",
    category: "other",
    query: "",
  };
}

/** With no places to show, start the map on the user's home instead of the world. */
function CenterOnHome({ home, hasPlaces }: { home: HomeBase | null; hasPlaces: boolean }) {
  const map = useMap();
  const done = useRef(false); // only once: don't fight the user's panning
  useEffect(() => {
    if (!map || !home || hasPlaces || done.current) return;
    map.setCenter({ lat: home.lat, lng: home.lng });
    map.setZoom(11);
    done.current = true;
  }, [map, home, hasPlaces]);
  return null;
}

export function MapPanel({ places, onClear }: Props) {
  const { home } = useHomeBase();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // A place clicked on the map that the chat didn't recommend.
  const [explored, setExplored] = useState<Place | null>(null);
  // Show the "click any place" hint until the first time it's used.
  const [hintSeen, setHintSeen] = useState(() => localStorage.getItem("mapClickHintSeen") === "1");
  // Only show the card while its place is still on the map
  const selected =
    places.find((p) => p.place_id === selectedId) ??
    (explored?.place_id === selectedId ? explored : null);

  const handleMapClick = (e: MapMouseEvent) => {
    const { placeId, latLng } = e.detail;
    if (!placeId || !latLng) {
      // Empty map: close the card and drop the explored pin.
      setSelectedId(null);
      setExplored(null);
      return;
    }
    // A place icon on the map: show our card instead of Google's popup.
    e.stop();
    if (!hintSeen) {
      localStorage.setItem("mapClickHintSeen", "1");
      setHintSeen(true);
    }
    if (!places.some((p) => p.place_id === placeId)) {
      setExplored(exploredPlace(placeId, latLng.lat, latLng.lng));
    }
    setSelectedId(placeId);
  };

  if (!API_KEY) {
    return (
      <div className="flex h-full items-center justify-center bg-gray-100 dark:bg-gray-800 p-8">
        <div className="text-center text-gray-500 dark:text-gray-400">
          <p className="text-lg font-medium mb-2">Map not configured</p>
          <p className="text-sm">
            Add your Google Maps API key to{" "}
            <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded">frontend/.env</code>{" "}
            as{" "}
            <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded">
              VITE_GOOGLE_MAPS_API_KEY
            </code>
          </p>
        </div>
      </div>
    );
  }

  return (
    <APIProvider apiKey={API_KEY}>
      <div className="relative h-full w-full">
        <Map
          defaultCenter={{ lat: 20, lng: 0 }}
          defaultZoom={2}
          mapId="travel-bot-map"
          className="h-full w-full"
          onClick={handleMapClick}
          clickableIcons
        >
          <PlaceMarkers places={places} selectedId={selected?.place_id ?? null} onSelect={setSelectedId} />
          <CenterOnHome home={home} hasPlaces={places.length > 0} />
          {home && (
            <AdvancedMarker position={{ lat: home.lat, lng: home.lng }} title={`Home base: ${home.city || home.address}`} zIndex={5}>
              <Pin background="#2563eb" borderColor="#1e3a8a" glyph="🏠" />
            </AdvancedMarker>
          )}
          {explored && !places.some((p) => p.place_id === explored.place_id) && (
            <AdvancedMarker
              position={{ lat: explored.lat, lng: explored.lng }}
              onClick={() => setSelectedId(explored.place_id)}
              zIndex={30}
            >
              <Pin background="#6b7280" borderColor="#111827" glyph="📍" scale={1.3} />
            </AdvancedMarker>
          )}
        </Map>

        {selected && (
          <PlaceDetailsPanel
            key={selected.place_id}
            place={selected}
            glyph={categoryStyle(selected.category).glyph}
            onClose={() => {
              setSelectedId(null);
              setExplored(null);
            }}
          />
        )}

        {!selected && !hintSeen && (
          <div className="pointer-events-none absolute bottom-6 left-1/2 z-10 -translate-x-1/2 rounded-full bg-gray-900/75 px-3 py-1 text-xs text-white">
            Tip: click any place on the map to see its details
          </div>
        )}

        {places.length > 0 && onClear && (
          <button
            onClick={onClear}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-10 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-sm font-medium px-4 py-2 rounded-full shadow-md border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            Clear map
          </button>
        )}
      </div>
    </APIProvider>
  );
}
