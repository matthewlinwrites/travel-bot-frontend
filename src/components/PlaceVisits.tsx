import { useState, type FormEvent } from "react";
import { usePassport } from "../contexts/passportContext";
import type { SavedPlace, Visit, VisitInput, VisitLink } from "../types/passport";

// Same rule the server enforces; checked here too so mistakes show while typing.
const GOOGLE_LINK =
  /^(https:\/\/)?docs\.google\.com\/(document|spreadsheets)\/(u\/\d+\/)?d\/[A-Za-z0-9_-]{10,}([/?#]\S*)?$/;

function linkKind(url: string): "doc" | "sheet" | null {
  const m = GOOGLE_LINK.exec(url.trim());
  return m ? (m[2] === "document" ? "doc" : "sheet") : null;
}

/** "2026-04-01" as a local date (new Date("2026-04-01") would be UTC midnight). */
function parseDay(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "Apr 1 – 10, 2026", "Mar 30 – Apr 2, 2026", "Dec 28, 2025 – Jan 3, 2026" */
function formatVisitRange(start: string, end: string): string {
  const a = parseDay(start);
  const b = parseDay(end);
  const md = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (start === end) return `${md(a)}, ${a.getFullYear()}`;
  if (a.getFullYear() !== b.getFullYear()) return `${md(a)}, ${a.getFullYear()} – ${md(b)}, ${b.getFullYear()}`;
  if (a.getMonth() === b.getMonth()) return `${md(a)} – ${b.getDate()}, ${a.getFullYear()}`;
  return `${md(a)} – ${md(b)}, ${a.getFullYear()}`;
}

function dayCount(start: string, end: string): number {
  return Math.round((parseDay(end).getTime() - parseDay(start).getTime()) / 86_400_000) + 1;
}

const LINK_STYLE = {
  doc: { label: "Doc", badge: "bg-blue-600", name: "Google Doc" },
  sheet: { label: "Sheet", badge: "bg-green-600", name: "Google Sheet" },
} as const;

function LinkChip({ link }: { link: VisitLink }) {
  const style = LINK_STYLE[link.kind];
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-gray-200 bg-white py-0.5 pl-0.5 pr-2.5 text-xs text-gray-700 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
      title={link.url}
    >
      <span className={`rounded-full px-1.5 py-px text-[10px] font-semibold text-white ${style.badge}`}>
        {style.label}
      </span>
      <span className="truncate">{link.title || style.name}</span>
    </a>
  );
}

/** A place's visits: the list, plus logging and editing them. */
export function PlaceVisits({ place }: { place: SavedPlace }) {
  const { saveVisit, removeVisit } = usePassport();
  const [editing, setEditing] = useState<number | "new" | null>(place.visits.length === 0 ? "new" : null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  return (
    <div className="space-y-2 border-t border-gray-100 px-3 pb-3 pt-2 dark:border-gray-800">
      {place.visits.map((v) =>
        editing === v.id ? (
          <VisitForm
            key={v.id}
            initial={v}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              await saveVisit(place.place_id, v.id, input);
              setEditing(null);
            }}
          />
        ) : (
          <div key={v.id} className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-800/60">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-gray-900 dark:text-white">
                  {formatVisitRange(v.start_date, v.end_date)}
                  <span className="ml-2 text-xs font-normal text-gray-500 dark:text-gray-400">
                    {dayCount(v.start_date, v.end_date)} {dayCount(v.start_date, v.end_date) === 1 ? "day" : "days"}
                  </span>
                </div>
                {v.note && <p className="mt-0.5 whitespace-pre-line text-xs text-gray-600 dark:text-gray-300">{v.note}</p>}
              </div>
              {confirmDelete === v.id ? (
                <div className="flex shrink-0 items-center gap-1 text-xs">
                  <span className="text-gray-600 dark:text-gray-300">Delete this visit?</span>
                  <button
                    onClick={async () => {
                      setDeleteError(null);
                      try {
                        await removeVisit(v.id);
                        setConfirmDelete(null);
                      } catch (e) {
                        setDeleteError((e as Error).message);
                      }
                    }}
                    className="rounded px-1.5 py-0.5 font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
                  >
                    Delete
                  </button>
                  <button
                    onClick={() => setConfirmDelete(null)}
                    className="rounded px-1.5 py-0.5 text-gray-600 hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-700"
                  >
                    Keep
                  </button>
                </div>
              ) : (
                <div className="flex shrink-0 gap-1 text-xs">
                  <button
                    onClick={() => setEditing(v.id)}
                    className="rounded px-1.5 py-0.5 text-gray-600 hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-700"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => setConfirmDelete(v.id)}
                    className="rounded px-1.5 py-0.5 text-gray-600 hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-700"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
            {v.links.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {v.links.map((l) => (
                  <LinkChip key={l.id} link={l} />
                ))}
              </div>
            )}
            {deleteError && confirmDelete === v.id && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{deleteError}</p>
            )}
          </div>
        )
      )}

      {editing === "new" ? (
        <VisitForm
          onCancel={place.visits.length ? () => setEditing(null) : undefined}
          onSave={async (input) => {
            await saveVisit(place.place_id, null, input);
            setEditing(null);
          }}
        />
      ) : (
        <button
          onClick={() => setEditing("new")}
          className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
        >
          + Log a visit
        </button>
      )}
    </div>
  );
}

interface LinkRow {
  url: string;
  title: string;
}

function VisitForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: Visit;
  onSave: (input: VisitInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [start, setStart] = useState(initial?.start_date ?? "");
  const [end, setEnd] = useState(initial?.end_date ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [links, setLinks] = useState<LinkRow[]>(
    initial?.links.map((l) => ({ url: l.url, title: l.title })) ?? []
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filledLinks = links.filter((l) => l.url.trim());
  const badLink = filledLinks.find((l) => !linkKind(l.url));
  const endBeforeStart = !!start && !!end && end < start;
  const canSave = !!start && !!end && !endBeforeStart && !badLink && !saving;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        start_date: start,
        end_date: end,
        note: note.trim(),
        links: filledLinks.map((l) => ({ url: l.url.trim(), title: l.title.trim() })),
      });
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  const input =
    "rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-gray-600 dark:bg-gray-800 dark:text-white";

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/40 p-3 dark:border-blue-900 dark:bg-blue-950/20">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-gray-600 dark:text-gray-300">
          <span className="mb-0.5 block font-medium">Start date</span>
          <input
            type="date"
            required
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              // A one-day trip is the common start: fill the end date too.
              if (!end || end < e.target.value) setEnd(e.target.value);
            }}
            className={input}
          />
        </label>
        <label className="text-xs text-gray-600 dark:text-gray-300">
          <span className="mb-0.5 block font-medium">End date</span>
          <input
            type="date"
            required
            min={start || undefined}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            className={input}
          />
        </label>
        {start && end && !endBeforeStart && (
          <span className="pb-1.5 text-xs text-gray-500 dark:text-gray-400">
            {dayCount(start, end)} {dayCount(start, end) === 1 ? "day" : "days"}
          </span>
        )}
      </div>
      {endBeforeStart && <p className="text-xs text-red-600 dark:text-red-400">The end date can't be before the start date.</p>}

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder="Notes (optional)"
        className={`${input} w-full resize-y`}
      />

      <div className="space-y-1.5">
        <div className="text-xs font-medium text-gray-600 dark:text-gray-300">Itinerary (Google Docs or Sheets)</div>
        {links.map((l, i) => {
          const kind = l.url.trim() ? linkKind(l.url) : null;
          return (
            <div key={i} className="flex items-center gap-1.5">
              <span
                className={`w-12 shrink-0 rounded-full py-px text-center text-[10px] font-semibold ${
                  kind ? `text-white ${LINK_STYLE[kind].badge}` : "bg-gray-200 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
                }`}
              >
                {kind ? LINK_STYLE[kind].label : "Link"}
              </span>
              <input
                type="url"
                value={l.url}
                onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
                placeholder="https://docs.google.com/…"
                aria-label="Google Docs or Sheets link"
                className={`${input} min-w-0 flex-[2] ${l.url.trim() && !kind ? "border-red-400 dark:border-red-500" : ""}`}
              />
              <input
                value={l.title}
                onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                maxLength={200}
                placeholder="Name (optional)"
                aria-label="Link name"
                className={`${input} min-w-0 flex-1`}
              />
              <button
                type="button"
                onClick={() => setLinks(links.filter((_, j) => j !== i))}
                className="shrink-0 rounded px-1.5 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700"
                aria-label="Remove link"
              >
                ✕
              </button>
            </div>
          );
        })}
        {badLink && (
          <p className="text-xs text-red-600 dark:text-red-400">
            Only Google Docs and Google Sheets links work here (docs.google.com/document/… or /spreadsheets/…).
          </p>
        )}
        {links.length < 20 && (
          <button
            type="button"
            onClick={() => setLinks([...links, { url: "", title: "" }])}
            className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            + Add a Google Docs or Sheets link
          </button>
        )}
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!canSave}
          className="rounded-md bg-blue-600 px-3 py-1 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? "Saving…" : initial ? "Save visit" : "Log visit"}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md px-3 py-1 text-sm text-gray-600 hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-700"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
