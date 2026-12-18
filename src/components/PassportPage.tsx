import { useEffect, useMemo, useState } from "react";
import { APIProvider, AdvancedMarker, Map, Pin, useMap } from "@vis.gl/react-google-maps";
import { searchPassportPlaces } from "../api/passport";
import { usePassport } from "../contexts/passportContext";
import type { CountryStamp, PassportStatus, PlaceKind, PlaceSuggestion, SavedPlace } from "../types/passport";
import { flagEmoji } from "../utils/flags";
import { useHomeBase } from "../hooks/useHomeBase";
import type { HomeBase } from "../types/homeBase";
import { PassportButtons } from "./PassportButtons";
import { PlaceVisits } from "./PlaceVisits";

const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? "";

const KIND_ICON: Record<PlaceKind, string> = { country: "🌍", region: "🗺️", city: "🏙️", place: "📍" };
const KIND_LABEL: Record<PlaceKind, string> = { country: "Country", region: "Region", city: "City", place: "Place" };

const PIN: Record<PassportStatus, { background: string; border: string; glyph: string }> = {
  been: { background: "#059669", border: "#065f46", glyph: "✓" },
  want: { background: "#f59e0b", border: "#b45309", glyph: "★" },
};

export function PassportPage({ onBack }: { onBack: () => void }) {
  const { passport, error } = usePassport();
  const [tab, setTab] = useState<PassportStatus>("been");

  const places = passport?.places ?? [];
  const summary = passport?.summary;

  return (
    <div className="flex h-screen flex-col bg-white dark:bg-gray-900">
      <header className="flex items-center gap-3 border-b px-4 py-3 dark:border-gray-700">
        <button
          onClick={onBack}
          className="rounded-full p-2 text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
          aria-label="Back to chat"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
            <path fillRule="evenodd" d="M12.7 4.3a1 1 0 010 1.4L8.42 10l4.3 4.3a1 1 0 01-1.42 1.4l-5-5a1 1 0 010-1.4l5-5a1 1 0 011.4 0z" clipRule="evenodd" />
          </svg>
        </button>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-white">🛂 Passport</h1>
      </header>

      {error && (
        <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div className="w-[55%] min-w-0 overflow-y-auto p-6">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Countries" value={summary?.countries_been} />
            <Stat label="Cities" value={summary?.cities_been} />
            <Stat label="Places" value={summary?.places_been} />
            <Stat label="Visits" value={summary?.visits_count} />
            <Stat label="Days traveled" value={summary?.days_traveled} />
            <Stat label="Want to go" value={summary?.want_count} accent />
          </div>

          <AddPlace />

          {/* Stamps */}
          <section className="mt-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Stamps
            </h2>
            {summary && summary.stamps.length > 0 ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3">
                {summary.stamps.map((c) => (
                  <Stamp key={c.code} country={c} places={places} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {passport
                  ? "No stamps yet. Mark a country, city or place you've been to earn its country's stamp."
                  : "Loading…"}
              </p>
            )}
            {summary && summary.wishlist_countries.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                <span className="font-medium">Dreaming of:</span>
                {summary.wishlist_countries.map((c) => (
                  <DreamChip key={c.code} country={c} />
                ))}
              </div>
            )}
          </section>

          {/* Lists */}
          <section className="mt-8">
            <div className="mb-3 flex gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-800" role="tablist">
              {(["been", "want"] as const).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${
                    tab === t
                      ? "bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white"
                      : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                  }`}
                >
                  {t === "been" ? "✓ Been" : "★ Want to go"} ({places.filter((p) => p.status === t).length})
                </button>
              ))}
            </div>
            <PlaceList places={places.filter((p) => p.status === tab)} status={tab} />
          </section>
        </div>

        <div className="w-[45%] border-l dark:border-gray-700">
          <PassportMap places={places} />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: number | undefined; accent?: boolean }) {
  return (
    <div className="rounded-xl border border-gray-200 px-4 py-3 dark:border-gray-700">
      <div className={`text-2xl font-semibold tabular-nums ${accent ? "text-amber-600 dark:text-amber-400" : "text-gray-900 dark:text-white"}`}>
        {value ?? "–"}
      </div>
      <div className="text-xs text-gray-500 dark:text-gray-400">{label}</div>
    </div>
  );
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** Small × shown on hover/focus over a stamp or chip. */
function RemoveButton({ label, onClick, className = "" }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-5 w-5 items-center justify-center rounded-full text-xs leading-none text-gray-500 hover:bg-red-100 hover:text-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 dark:text-gray-400 dark:hover:bg-red-950 dark:hover:text-red-400 ${className}`}
    >
      ✕
    </button>
  );
}

function Stamp({ country, places }: { country: CountryStamp; places: SavedPlace[] }) {
  const { removeCountry } = usePassport();
  const year = country.first_visited?.slice(0, 4);

  const remove = () => {
    // Say exactly what goes: the stamp is made of these "been" places.
    const been = places.filter((p) => p.status === "been" && p.country_code === country.code);
    const visits = been.reduce((n, p) => n + p.visits.length, 0);
    const names = been.slice(0, 5).map((p) => `• ${p.name}`).join("\n");
    const more = been.length > 5 ? `\n• …and ${been.length - 5} more` : "";
    const visitNote = visits ? `\n\nThis also deletes ${plural(visits, "logged visit")} and their itinerary links.` : "";
    if (
      window.confirm(
        `Remove the ${country.name} stamp?\n\nThis removes ${plural(been.length, "place")} you've been:\n${names}${more}${visitNote}`
      )
    ) {
      removeCountry(country.code, "been");
    }
  };

  return (
    <div
      className="group relative flex flex-col items-center rounded-2xl border-2 border-dashed border-emerald-600/60 px-2 py-3 text-center dark:border-emerald-400/50"
      title={`${country.name}: ${country.been} saved ${country.been === 1 ? "place" : "places"}`}
    >
      <RemoveButton
        label={`Remove ${country.name} stamp`}
        onClick={remove}
        className="absolute right-1 top-1 opacity-0 group-hover:opacity-100 focus:opacity-100"
      />
      <span className="text-3xl leading-none">{flagEmoji(country.code) || "🌍"}</span>
      <span className="mt-1 line-clamp-2 text-sm font-semibold text-gray-900 dark:text-white">{country.name}</span>
      <span className="text-[11px] uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
        {year ? `Since ${year}` : `${country.been} ${country.been === 1 ? "place" : "places"}`}
      </span>
    </div>
  );
}

function DreamChip({ country }: { country: CountryStamp }) {
  const { removeCountry } = usePassport();
  const remove = () => {
    if (
      country.want <= 1 ||
      window.confirm(`Remove ${country.name} from "Dreaming of"? This removes ${plural(country.want, "want-to-go place")} there.`)
    ) {
      removeCountry(country.code, "want");
    }
  };
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 py-0.5 pl-2.5 pr-1 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
      <span aria-hidden>{flagEmoji(country.code)}</span>
      {country.name}
      <RemoveButton label={`Remove ${country.name} from Dreaming of`} onClick={remove} />
    </span>
  );
}

function AddPlace() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Search as you type, after a short pause.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      searchPassportPlaces(q)
        .then((r) => {
          if (cancelled) return;
          setResults(r);
          setError(null);
        })
        .catch((e: Error) => !cancelled && setError(e.message))
        .finally(() => !cancelled && setSearching(false));
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const showResults = query.trim().length >= 2;

  return (
    <div className="mt-6">
      <label htmlFor="passport-search" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
        Add a country, city or place
      </label>
      <input
        id="passport-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="e.g. Japan, Lisbon, Louvre Museum"
        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
        autoComplete="off"
      />
      {showResults && (
        <div className="mt-2 divide-y rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
          {error ? (
            <p className="px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2 text-sm text-gray-500">{searching ? "Searching…" : "No matches"}</p>
          ) : (
            results.map((r) => (
              <div key={r.place_id} className="flex items-center gap-3 px-3 py-2">
                <span className="text-lg" aria-hidden>{KIND_ICON[r.kind]}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-gray-900 dark:text-white">{r.name}</div>
                  <div className="truncate text-xs text-gray-500 dark:text-gray-400">
                    {KIND_LABEL[r.kind]}
                    {r.secondary && ` · ${r.secondary}`}
                  </div>
                </div>
                <PassportButtons placeId={r.place_id} size="sm" />
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function PlaceRow({ place: p }: { place: SavedPlace }) {
  const { setStatus } = usePassport();
  const [open, setOpen] = useState(false);
  const n = p.visits.length;
  const legacyDate = n === 0 && p.visited_on;
  return (
    <li className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-3 px-3 py-2">
        <span className="text-lg" aria-hidden title={KIND_LABEL[p.kind]}>{KIND_ICON[p.kind]}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-gray-900 dark:text-white">{p.name}</div>
          <div className="truncate text-xs text-gray-500 dark:text-gray-400">
            {[
              p.type_label || KIND_LABEL[p.kind],
              p.kind === "place" ? p.city : "",
              legacyDate ? `Visited ${legacyDate}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
            n
              ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              : "border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
          }`}
        >
          {n ? `${n} ${n === 1 ? "visit" : "visits"}` : "Log a visit"}
          <span aria-hidden className={`transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
        </button>
        <PassportButtons placeId={p.place_id} size="sm" />
        <RemoveButton
          label={`Delete ${p.name} from your passport`}
          onClick={() => {
            if (
              n === 0 ||
              window.confirm(`Delete ${p.name}? This also deletes ${plural(n, "logged visit")} and their itinerary links.`)
            ) {
              setStatus(p.place_id, null);
            }
          }}
        />
      </div>
      {open && <PlaceVisits place={p} />}
    </li>
  );
}

function PlaceList({ places, status }: { places: SavedPlace[]; status: PassportStatus }) {

  // Group by country, countries alphabetically; places keep most-recent-first.
  const groups = useMemo(() => {
    const byCountry: Record<string, { name: string; code: string; items: SavedPlace[] }> = {};
    for (const p of places) {
      const key = p.country_code || "??";
      byCountry[key] ??= { name: p.country_name || "Elsewhere", code: p.country_code, items: [] };
      byCountry[key].items.push(p);
    }
    return Object.values(byCountry).sort((a, b) => a.name.localeCompare(b.name));
  }, [places]);

  if (places.length === 0) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        {status === "been"
          ? "Nothing here yet. Search above, or open any place on the chat map and tap “Been here”."
          : "Your wishlist is empty. Search above, or open any place on the chat map and tap “Want to go”."}
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g.code || g.name}>
          <h3 className="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
            {flagEmoji(g.code)} {g.name}
          </h3>
          <ul className="space-y-2">
            {g.items.map((p) => (
              <PlaceRow key={p.place_id} place={p} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function FitToPlaces({ places, home }: { places: SavedPlace[]; home: HomeBase | null }) {
  const map = useMap();
  const key = places.map((p) => p.place_id).join("|") + `|home:${home?.place_id ?? ""}`;
  useEffect(() => {
    const points = [...places, ...(home ? [home] : [])];
    if (!map || points.length === 0) return;
    if (points.length === 1) {
      map.setCenter({ lat: points[0].lat, lng: points[0].lng });
      map.setZoom(places[0]?.kind === "country" ? 4 : 10);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, 48);
    // Refit only when the set of places changes, not on every status edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

function PassportMap({ places }: { places: SavedPlace[] }) {
  const { home } = useHomeBase();
  if (!API_KEY) {
    return (
      <div className="flex h-full items-center justify-center bg-gray-100 p-8 text-sm text-gray-500 dark:bg-gray-800 dark:text-gray-400">
        Add VITE_GOOGLE_MAPS_API_KEY to frontend/.env to see your passport map.
      </div>
    );
  }
  return (
    <APIProvider apiKey={API_KEY}>
      <Map defaultCenter={{ lat: 20, lng: 0 }} defaultZoom={2} mapId="travel-bot-map" className="h-full w-full">
        <FitToPlaces places={places} home={home} />
        {home && (
          <AdvancedMarker position={{ lat: home.lat, lng: home.lng }} title="Home base" zIndex={40}>
            <Pin background="#2563eb" borderColor="#1e3a8a" glyph="🏠" scale={1.15} />
          </AdvancedMarker>
        )}
        {places.map((p) => (
          <AdvancedMarker key={p.place_id} position={{ lat: p.lat, lng: p.lng }} title={`${p.name} (${p.status === "been" ? "been" : "want to go"})`}>
            <Pin background={PIN[p.status].background} borderColor={PIN[p.status].border} glyph={PIN[p.status].glyph} glyphColor="#fff" />
          </AdvancedMarker>
        ))}
      </Map>
    </APIProvider>
  );
}
