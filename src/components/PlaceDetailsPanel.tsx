import { useEffect, useState } from "react";
import { fetchPlaceDetails } from "../api/places";
import { PassportButtons } from "./PassportButtons";
import type { Place, PlaceDetails } from "../types/chat";

// Details stay valid for the session; avoid refetching (and re-billing) on reopen.
const detailsCache = new Map<string, PlaceDetails>();

interface Props {
  place: Place;
  glyph: string;
  onClose: () => void;
}

function Stars({ rating }: { rating: number }) {
  const full = Math.round(rating * 2) / 2;
  return (
    <span className="inline-flex" aria-label={`${rating.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = full >= i ? "100%" : full >= i - 0.5 ? "50%" : "0%";
        return (
          <span key={i} className="relative inline-block text-gray-300">
            ★
            <span
              className="absolute inset-0 overflow-hidden text-amber-500"
              style={{ width: fill }}
            >
              ★
            </span>
          </span>
        );
      })}
    </span>
  );
}

export function PlaceDetailsPanel({ place, glyph, onClose }: Props) {
  const [details, setDetails] = useState<PlaceDetails | null>(
    detailsCache.get(place.place_id) ?? null
  );
  const [error, setError] = useState<string | null>(null);
  const [showHours, setShowHours] = useState(false);

  useEffect(() => {
    if (detailsCache.has(place.place_id)) return;
    let cancelled = false;
    fetchPlaceDetails(place.place_id)
      .then((d) => {
        detailsCache.set(place.place_id, d);
        if (!cancelled) setDetails(d);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [place.place_id]);

  // Until details arrive, show what the pin already knows
  const rating = details?.rating ?? place.rating;
  const ratingCount = details?.user_rating_count ?? place.user_rating_count;
  const priceLevel = details?.price_level || place.price_level;
  const typeLabel = details?.type_label || place.type_label;
  const photo = details?.photos[0];
  // Places clicked on the map arrive with only an id: the name comes with details.
  const name = details?.name || place.name;

  return (
    <div className="absolute inset-y-3 right-3 z-20 flex w-80 max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900">
      {/* Photos */}
      <div className="relative h-40 shrink-0 bg-gray-100 dark:bg-gray-800">
        {photo ? (
          <img src={photo.url} alt={name} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-4xl">
            {details || error ? glyph : <span className="animate-pulse">{glyph}</span>}
          </div>
        )}
        <button
          onClick={onClose}
          className="absolute right-2 top-2 rounded-full bg-black/50 px-2 py-0.5 text-sm text-white hover:bg-black/70"
          aria-label="Close"
        >
          ✕
        </button>
        {photo?.attribution && (
          <div className="absolute bottom-1 left-2 text-[10px] text-white/90 drop-shadow">
            Photo: {photo.attribution}
          </div>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm text-gray-800 dark:text-gray-100">
        {/* Header */}
        <div>
          <h2 className="text-lg font-semibold leading-tight">
            {name || (error ? "Unknown place" : <span className="text-gray-400">Loading…</span>)}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-gray-600 dark:text-gray-300">
            {rating != null && (
              <>
                <Stars rating={rating} />
                <span className="font-medium">{rating.toFixed(1)}</span>
                {ratingCount != null && (
                  <span className="text-gray-500">({ratingCount.toLocaleString()} reviews)</span>
                )}
              </>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-gray-600 dark:text-gray-300">
            {priceLevel && <span className="font-medium text-green-700 dark:text-green-400">{priceLevel}</span>}
            {priceLevel && typeLabel && <span>·</span>}
            {typeLabel && <span>{typeLabel}</span>}
          </div>
          <div className="mt-3">
            <PassportButtons placeId={place.place_id} />
          </div>
          {details?.open_now != null && (
            <div className={`mt-1 font-medium ${details.open_now ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
              {details.open_now ? "Open now" : "Closed now"}
            </div>
          )}
        </div>

        {/* Cost */}
        {details?.price_range && (
          <div className="rounded-lg bg-green-50 px-3 py-2 dark:bg-green-900/30">
            <div className="text-xs uppercase tracking-wide text-green-800 dark:text-green-300">
              Typical cost per person
            </div>
            <div className="text-base font-semibold text-green-900 dark:text-green-200">
              {details.price_range}
            </div>
          </div>
        )}

        {details?.summary && <p className="text-gray-700 dark:text-gray-300">{details.summary}</p>}

        {/* Features */}
        {details && details.features.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {details.features.map((f) => (
              <span
                key={f}
                className="rounded-full border border-gray-200 px-2 py-0.5 text-xs text-gray-700 dark:border-gray-600 dark:text-gray-300"
              >
                ✓ {f}
              </span>
            ))}
          </div>
        )}

        {/* Contact */}
        <div className="space-y-1 text-gray-700 dark:text-gray-300">
          {(details?.address || place.address) && <div>📍 {details?.address || place.address}</div>}
          {details?.phone && (
            <div>
              📞 <a href={`tel:${details.phone}`} className="hover:underline">{details.phone}</a>
            </div>
          )}
          {details?.website && (
            <div className="truncate">
              🌐{" "}
              <a href={details.website} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                {details.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
              </a>
            </div>
          )}
        </div>

        {/* Hours */}
        {details && details.hours.length > 0 && (
          <div>
            <button
              onClick={() => setShowHours((v) => !v)}
              className="text-sm font-medium text-gray-700 hover:underline dark:text-gray-200"
            >
              🕒 Hours {showHours ? "▴" : "▾"}
            </button>
            {showHours && (
              <ul className="mt-1 space-y-0.5 text-xs text-gray-600 dark:text-gray-400">
                {details.hours.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* More photos */}
        {details && details.photos.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {details.photos.slice(1).map((ph) => (
              <img
                key={ph.url}
                src={ph.url}
                alt={ph.attribution ? `Photo by ${ph.attribution}` : name}
                title={ph.attribution ? `Photo: ${ph.attribution}` : undefined}
                className="h-16 w-24 shrink-0 rounded object-cover"
              />
            ))}
          </div>
        )}

        {/* Reviews */}
        {details && details.reviews.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-semibold">Reviews</h3>
            {details.reviews.map((r, i) => (
              <div key={i} className="border-t border-gray-100 pt-2 dark:border-gray-800">
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  {r.rating != null && <Stars rating={r.rating} />}
                  <span className="font-medium text-gray-700 dark:text-gray-300">{r.author}</span>
                  {r.when && <span>· {r.when}</span>}
                </div>
                <p className="mt-1 line-clamp-4 text-gray-700 dark:text-gray-300">{r.text}</p>
              </div>
            ))}
          </div>
        )}

        {!details && !error && <div className="text-gray-400">Loading details…</div>}
        {error && <div className="text-red-600">Couldn't load details: {error}</div>}

        {(details?.maps_url || place.maps_url) && (
          <a
            href={details?.maps_url || place.maps_url}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-lg bg-blue-600 px-3 py-2 text-center font-medium text-white hover:bg-blue-700"
          >
            Open in Google Maps
          </a>
        )}
        <div className="text-center text-[10px] text-gray-400">Data from Google</div>
      </div>
    </div>
  );
}
