import { useEffect, useState } from "react";
import { searchPassportPlaces } from "../api/passport";
import { useHomeBase } from "../hooks/useHomeBase";
import type { PlaceSuggestion } from "../types/passport";

/** Settings section: view, change or remove your home address. Saves immediately. */
export function HomeBaseSection() {
  const { home, loading, error, change, clear } = useHomeBase();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const pick = async (s: PlaceSuggestion) => {
    setBusy(true);
    if (await change(s.place_id)) setEditing(false);
    setBusy(false);
  };

  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Home base
      </h2>
      <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">
        Your home address, used as the starting point for trip ideas, flights and travel
        times. The assistant only sees your city, never your street address.
      </p>

      {loading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : home && !editing ? (
        <div className="flex items-start gap-3 rounded-lg border border-gray-200 px-3 py-2.5 dark:border-gray-700">
          <span className="text-xl leading-none" aria-hidden>🏠</span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-gray-900 dark:text-white">{home.address || home.name}</div>
            <div className="text-xs text-gray-500 dark:text-gray-400">
              {[home.city, home.country_name].filter(Boolean).join(", ")}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-lg border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            Change
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("Remove your home base?")) return;
              setBusy(true);
              await clear();
              setBusy(false);
            }}
            className="rounded-lg border border-red-300 px-3 py-1 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-700 dark:text-red-400 dark:hover:bg-red-900/20"
          >
            Remove
          </button>
        </div>
      ) : (
        <AddressSearch
          busy={busy}
          onPick={pick}
          onCancel={home ? () => setEditing(false) : undefined}
        />
      )}

      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </section>
  );
}

function AddressSearch({
  busy,
  onPick,
  onCancel,
}: {
  busy: boolean;
  onPick: (s: PlaceSuggestion) => void;
  onCancel?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchPassportPlaces(q)
        .then((r) => {
          if (cancelled) return;
          setResults(r);
          setSearchError(null);
        })
        .catch((e: Error) => !cancelled && setSearchError(e.message));
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const show = query.trim().length >= 3;

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          // Inside the settings form: Enter must not submit it.
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder="Start typing your address"
          aria-label="Home address"
          autoComplete="off"
          autoFocus={!!onCancel}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
        />
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            Cancel
          </button>
        )}
      </div>
      {show && (
        <ul className="mt-2 divide-y rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
          {searchError ? (
            <li className="px-3 py-2 text-sm text-red-600 dark:text-red-400">{searchError}</li>
          ) : results.length === 0 ? (
            <li className="px-3 py-2 text-sm text-gray-500">Searching…</li>
          ) : (
            results.map((r) => (
              <li key={r.place_id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPick(r)}
                  className="w-full px-3 py-2 text-left hover:bg-gray-50 disabled:opacity-50 dark:hover:bg-gray-800"
                >
                  <div className="truncate text-sm font-medium text-gray-900 dark:text-white">{r.name}</div>
                  {r.secondary && (
                    <div className="truncate text-xs text-gray-500 dark:text-gray-400">{r.secondary}</div>
                  )}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
