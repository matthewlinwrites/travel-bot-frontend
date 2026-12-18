import { useEffect, useState } from "react";
import {
  APIProvider,
  Map,
  AdvancedMarker,
  Pin,
  useMap,
} from "@vis.gl/react-google-maps";
import type { Place, PlaceCategory } from "../types/chat";
import { PlaceDetailsPanel } from "./PlaceDetailsPanel";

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

export function MapPanel({ places, onClear }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Only show the card while its place is still on the map
  const selected = places.find((p) => p.place_id === selectedId) ?? null;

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
          onClick={() => setSelectedId(null)}
        >
          <PlaceMarkers places={places} selectedId={selected?.place_id ?? null} onSelect={setSelectedId} />
        </Map>

        {selected && (
          <PlaceDetailsPanel
            key={selected.place_id}
            place={selected}
            glyph={categoryStyle(selected.category).glyph}
            onClose={() => setSelectedId(null)}
          />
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
