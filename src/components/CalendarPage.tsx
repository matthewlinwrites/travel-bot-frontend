import { useState, useEffect, useCallback, useRef, useMemo, type ReactNode } from "react";
import { useAuth } from "../contexts/AuthContext";
import { listCalendarEvents, type CalendarEvent } from "../api/google";
import type { User } from "../types/chat";
import { chipTitle, eventColor, formatRange, formatTime, titleOf } from "./calendarEvents";

interface Props {
  onBack: () => void;
}

type View = "day" | "week" | "month";

const VIEWS: { id: View; label: string; key: string }[] = [
  { id: "day", label: "Day", key: "D" },
  { id: "week", label: "Week", key: "W" },
  { id: "month", label: "Month", key: "M" },
];

const HOUR_HEIGHT = 48; // keep in sync with .calendar-hours in index.css
const GUTTER = 64;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

// The user's timezone, shown in the grid corner ("GMT-8") and in event details.
const USER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const USER_TZ_OFFSET =
  new Intl.DateTimeFormat(undefined, { timeZoneName: "shortOffset" })
    .formatToParts(new Date())
    .find((p) => p.type === "timeZoneName")?.value ?? "";

// ---------- dates ----------

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** Weeks start on Sunday, as in Google Calendar's US default. */
function startOfWeek(d: Date): Date {
  const date = startOfDay(d);
  return addDays(date, -date.getDay());
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** The month's grid: Sunday before the 1st, 5 or 6 whole weeks. */
function monthGrid(anchor: Date): { start: Date; days: number } {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const daysInMonth = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  return { start: startOfWeek(first), days: Math.ceil((first.getDay() + daysInMonth) / 7) * 7 };
}

function getRange(view: View, anchor: Date): { start: Date; days: number } {
  if (view === "day") return { start: startOfDay(anchor), days: 1 };
  if (view === "week") return { start: startOfWeek(anchor), days: 7 };
  return monthGrid(anchor);
}

function isAllDay(event: CalendarEvent): boolean {
  return !event.start.dateTime && !!event.start.date;
}

function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

function formatHour(hour: number): string {
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return "12 PM";
  return `${hour - 12} PM`;
}

function formatTitle(view: View, anchor: Date, days: Date[]): string {
  if (view === "day") {
    return anchor.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
  }
  if (view === "month") {
    return anchor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }
  const first = days[0];
  const last = days[days.length - 1];
  const short = (d: Date) => d.toLocaleDateString(undefined, { month: "short" });
  if (first.getFullYear() !== last.getFullYear()) {
    return `${short(first)} ${first.getFullYear()} – ${short(last)} ${last.getFullYear()}`;
  }
  if (first.getMonth() !== last.getMonth()) {
    return `${short(first)} – ${short(last)} ${first.getFullYear()}`;
  }
  return first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

// ---------- layout ----------

interface PlacedEvent {
  event: CalendarEvent;
  start: Date;
  end: Date;
  startMin: number;
  endMin: number;
  top: number;
  height: number;
  col: number;
  cols: number;
}

/** Side-by-side columns for overlapping events, like Google's week view. */
function layoutDay(events: CalendarEvent[]): PlacedEvent[] {
  const items: PlacedEvent[] = events
    .map((event) => {
      const start = new Date(event.start.dateTime!);
      const end = new Date(event.end.dateTime!);
      const startMin = minutesOfDay(start);
      // Events that run past midnight stop at the bottom of the day.
      const endMin = isSameDay(start, end) ? minutesOfDay(end) : 24 * 60;
      const duration = Math.max(endMin - startMin, 15);
      return {
        event,
        start,
        end,
        startMin,
        endMin: startMin + duration,
        top: (startMin / 60) * HOUR_HEIGHT,
        height: (duration / 60) * HOUR_HEIGHT,
        col: 0,
        cols: 1,
      };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  let cluster: PlacedEvent[] = [];
  let clusterEnd = -1;
  let colEnds: number[] = [];
  const flush = () => {
    cluster.forEach((it) => (it.cols = colEnds.length));
    cluster = [];
    colEnds = [];
  };
  for (const it of items) {
    if (it.startMin >= clusterEnd) flush();
    let col = colEnds.findIndex((end) => end <= it.startMin);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(it.endMin);
    } else {
      colEnds[col] = it.endMin;
    }
    it.col = col;
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.endMin);
  }
  flush();
  return items;
}

interface DayEvents {
  allDay: CalendarEvent[];
  timed: CalendarEvent[];
}

function groupByDay(events: CalendarEvent[], days: Date[]): DayEvents[] {
  const byDay: DayEvents[] = days.map(() => ({ allDay: [], timed: [] }));
  for (const event of events) {
    if (isAllDay(event)) {
      // All-day events cover start.date up to, not including, end.date.
      const s = new Date(event.start.date + "T00:00:00");
      const e = new Date((event.end.date ?? event.start.date) + "T00:00:00");
      days.forEach((day, i) => {
        if (isSameDay(day, s) || (day > s && day < e)) byDay[i].allDay.push(event);
      });
    } else {
      const start = new Date(event.start.dateTime!);
      const i = days.findIndex((d) => isSameDay(d, start));
      if (i !== -1) byDay[i].timed.push(event);
    }
  }
  for (const d of byDay) {
    d.timed.sort((a, b) => a.start.dateTime!.localeCompare(b.start.dateTime!));
  }
  return byDay;
}

// ---------- small pieces ----------

const Chevron = ({ dir, className = "h-5 w-5" }: { dir: "left" | "right"; className?: string }) => (
  <svg viewBox="0 0 20 20" fill="currentColor" className={className}>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d={
        dir === "left"
          ? "M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z"
          : "M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
      }
    />
  </svg>
);

const iconButton =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-600 transition-colors hover:bg-gray-200/60 dark:text-gray-300 dark:hover:bg-gray-700";

const pillButton =
  "rounded-full border border-gray-400/70 px-5 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-200/60 dark:border-gray-500 dark:text-gray-200 dark:hover:bg-gray-700";

/** A date badge for the app icon: today's date, not anyone's logo. */
function DateBadge({ date }: { date: Date }) {
  return (
    <div className="flex h-9 w-9 shrink-0 flex-col overflow-hidden rounded-lg border border-blue-200 bg-white shadow-sm dark:border-gray-600 dark:bg-gray-800">
      <div className="h-2 bg-blue-600" />
      <div className="flex flex-1 items-center justify-center text-sm font-semibold text-blue-700 dark:text-blue-300">
        {date.getDate()}
      </div>
    </div>
  );
}

function ViewMenu({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const [open, setOpen] = useState(false);
  const current = VIEWS.find((v) => v.id === view)!;
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`${pillButton} flex items-center gap-2 !pr-3`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {current.label}
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
          <path d="M5 8l5 5 5-5H5z" />
        </svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="absolute right-0 z-40 mt-1 w-48 overflow-hidden rounded-md bg-white py-2 shadow-[0_4px_16px_rgba(0,0,0,0.2)] dark:bg-gray-800"
          >
            {VIEWS.map((v) => (
              <button
                key={v.id}
                role="menuitem"
                onClick={() => {
                  onChange(v.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 ${
                  v.id === view ? "bg-gray-100 dark:bg-gray-700" : ""
                }`}
              >
                <span>{v.label}</span>
                <span className="text-xs text-gray-500 dark:text-gray-400">{v.key}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** The sidebar's small month: pick any date to jump there. */
function MiniMonth({
  anchor,
  view,
  today,
  onPick,
}: {
  anchor: Date;
  view: View;
  today: Date;
  onPick: (d: Date) => void;
}) {
  const [month, setMonth] = useState(() => new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  // Follow the main view when it moves to another month.
  const anchorMonthKey = anchor.getFullYear() * 12 + anchor.getMonth();
  const [shownKey, setShownKey] = useState(anchorMonthKey);
  if (shownKey !== anchorMonthKey) {
    setShownKey(anchorMonthKey);
    setMonth(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  }

  const { start } = monthGrid(month);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const range = getRange(view, anchor);
  const rangeEnd = addDays(range.start, range.days);

  return (
    <div className="px-2">
      <div className="mb-1 flex items-center justify-between pl-2">
        <div className="text-sm font-medium text-gray-800 dark:text-gray-100">
          {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </div>
        <div className="flex">
          <button
            className={`${iconButton} !h-7 !w-7`}
            aria-label="Previous month"
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          >
            <Chevron dir="left" className="h-4 w-4" />
          </button>
          <button
            className={`${iconButton} !h-7 !w-7`}
            aria-label="Next month"
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          >
            <Chevron dir="right" className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-[10px] font-medium text-gray-500 dark:text-gray-400">
        {WEEKDAY_LETTERS.map((l, i) => (
          <div key={i} className="py-1">
            {l}
          </div>
        ))}
        {cells.map((d) => {
          const isToday = isSameDay(d, today);
          const inRange = view !== "month" && d >= range.start && d < rangeEnd;
          const outside = d.getMonth() !== month.getMonth();
          return (
            <button
              key={d.getTime()}
              onClick={() => onPick(d)}
              className={`mx-auto my-px flex h-7 w-7 items-center justify-center rounded-full text-[11px] transition-colors ${
                isToday
                  ? "bg-blue-600 font-medium text-white"
                  : inRange
                    ? "bg-blue-100 font-medium text-blue-800 dark:bg-blue-900/50 dark:text-blue-200"
                    : outside
                      ? "text-gray-400 hover:bg-gray-200/60 dark:text-gray-500 dark:hover:bg-gray-700"
                      : "text-gray-700 hover:bg-gray-200/60 dark:text-gray-200 dark:hover:bg-gray-700"
              }`}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- page ----------

interface Selected {
  event: CalendarEvent;
  rect: DOMRect;
}

export function CalendarPage({ onBack }: Props) {
  const { user } = useAuth();
  const connected = !!user?.google_calendar_connected;

  const [view, setView] = useState<View>(() => (window.innerWidth < 640 ? "day" : "week"));
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 1024);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(new Date());
  const [selected, setSelected] = useState<Selected | null>(null);

  const range = getRange(view, anchor);
  const rangeKey = range.start.getTime();
  const days = useMemo(
    () => Array.from({ length: range.days }, (_, i) => addDays(new Date(rangeKey), i)),
    [rangeKey, range.days]
  );
  const byDay = useMemo(() => groupByDay(events, days), [events, days]);
  const today = startOfDay(now);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const fetchEvents = useCallback(async () => {
    if (!connected) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await listCalendarEvents(
        new Date(rangeKey).toISOString(),
        addDays(new Date(rangeKey), range.days).toISOString(),
        250
      );
      setEvents(data.items || []);
    } catch (err) {
      console.error("Failed to load events:", err);
      setError("Couldn't load your calendar.");
    } finally {
      setLoading(false);
    }
  }, [connected, rangeKey, range.days]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const navigate = useCallback(
    (offset: number) => {
      setSelected(null);
      setAnchor((prev) =>
        view === "month"
          ? new Date(prev.getFullYear(), prev.getMonth() + offset, 1)
          : addDays(prev, offset * (view === "week" ? 7 : 1))
      );
    },
    [view]
  );
  const goToToday = useCallback(() => {
    setSelected(null);
    setAnchor(startOfDay(new Date()));
  }, []);
  const changeView = useCallback((v: View) => {
    setSelected(null);
    setView(v);
  }, []);
  const openDay = useCallback((d: Date) => {
    setSelected(null);
    setAnchor(startOfDay(d));
    setView("day");
  }, []);

  // Keyboard shortcuts: d/w/m switch views, t = today, j/k or arrows move.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.key === "Escape") setSelected(null);
      else if (k === "t") goToToday();
      else if (k === "d") changeView("day");
      else if (k === "w") changeView("week");
      else if (k === "m") changeView("month");
      else if (k === "j" || k === "n" || e.key === "ArrowRight") navigate(1);
      else if (k === "k" || k === "p" || e.key === "ArrowLeft") navigate(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, goToToday, changeView]);

  const openEvent = (event: CalendarEvent, el: HTMLElement) =>
    setSelected({ event, rect: el.getBoundingClientRect() });

  const viewNoun = view === "day" ? "day" : view === "week" ? "week" : "month";

  let body: ReactNode = null;
  if (connected) {
    body =
      view === "month" ? (
        <MonthGrid
          days={days}
          month={anchor.getMonth()}
          byDay={byDay}
          today={today}
          user={user}
          onOpen={openEvent}
          onPickDay={openDay}
        />
      ) : (
        <TimeGrid
          days={days}
          byDay={byDay}
          now={now}
          today={today}
          selectedId={selected?.event.id}
          user={user}
          onOpen={openEvent}
          onPickDay={openDay}
          onScroll={() => selected && setSelected(null)}
        />
      );
  }

  return (
    <div className="flex h-screen flex-col bg-[#f8fafd] text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      {/* Top bar */}
      <header className="flex items-center gap-1 px-2 py-2 sm:px-3">
        <button onClick={onBack} className={iconButton} aria-label="Back to chat" title="Back to chat">
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z"
            />
          </svg>
        </button>
        <button
          onClick={() => setSidebarOpen((o) => !o)}
          className={`${iconButton} hidden md:flex`}
          aria-label="Main menu"
          title="Main menu"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6">
            <path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" />
          </svg>
        </button>
        <div className="ml-1 mr-6 hidden items-center gap-2 sm:flex lg:mr-12">
          <DateBadge date={today} />
          <span className="text-[22px] text-gray-700 dark:text-gray-200">Calendar</span>
        </div>
        <button onClick={goToToday} className={`${pillButton} mr-2`} title={`Today (t)`}>
          Today
        </button>
        <button onClick={() => navigate(-1)} className={iconButton} aria-label={`Previous ${viewNoun}`} title={`Previous ${viewNoun} (k)`}>
          <Chevron dir="left" />
        </button>
        <button onClick={() => navigate(1)} className={iconButton} aria-label={`Next ${viewNoun}`} title={`Next ${viewNoun} (j)`}>
          <Chevron dir="right" />
        </button>
        <h2 className="ml-3 min-w-0 truncate text-lg text-gray-800 sm:text-[22px] dark:text-gray-100">
          {formatTitle(view, anchor, days)}
        </h2>
        <div className="ml-auto pl-2">
          <ViewMenu view={view} onChange={changeView} />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Sidebar */}
        {sidebarOpen && (
          <aside className="hidden w-64 shrink-0 flex-col gap-6 overflow-y-auto pb-4 pt-2 md:flex">
            <MiniMonth anchor={anchor} view={view} today={today} onPick={(d) => {
              setSelected(null);
              setAnchor(startOfDay(d));
            }} />
            <div className="px-4 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
              <div className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-200">Time zone</div>
              {USER_TZ} ({USER_TZ_OFFSET})
            </div>
            <div className="px-4 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
              <div className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-200">Shortcuts</div>
              <div><Kbd>d</Kbd> <Kbd>w</Kbd> <Kbd>m</Kbd> day, week, month</div>
              <div><Kbd>t</Kbd> today · <Kbd>j</Kbd> <Kbd>k</Kbd> next, previous</div>
            </div>
          </aside>
        )}

        {/* Main surface */}
        <main className="relative mb-2 mr-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-white max-md:ml-2 md:ml-0 dark:bg-gray-900">
          <div className="absolute inset-x-0 top-0 z-30 h-0.5 overflow-hidden">
            {loading && connected && <div className="calendar-loading absolute inset-y-0 w-1/3 bg-blue-500" />}
          </div>

          {!connected && (
            <div className="m-6 rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800 dark:border-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-300">
              Google Calendar is not connected. Go to{" "}
              <button onClick={onBack} className="font-medium underline hover:no-underline">
                Settings
              </button>{" "}
              to connect your account.
            </div>
          )}

          {error && (
            <div className="mx-4 mt-3 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
              {error}
              <button onClick={fetchEvents} className="font-medium underline hover:no-underline">
                Retry
              </button>
            </div>
          )}

          {body}
        </main>
      </div>

      {selected && <EventPopover selected={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-gray-300 bg-white px-1 font-mono text-[10px] text-gray-600 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300">
      {children}
    </kbd>
  );
}

// ---------- day & week ----------

function TimeGrid({
  days,
  byDay,
  now,
  today,
  selectedId,
  user,
  onOpen,
  onPickDay,
  onScroll,
}: {
  days: Date[];
  byDay: DayEvents[];
  now: Date;
  today: Date;
  selectedId?: string;
  user: User | null;
  onOpen: (e: CalendarEvent, el: HTMLElement) => void;
  onPickDay: (d: Date) => void;
  onScroll: () => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const placed = useMemo(() => byDay.map((d) => layoutDay(d.timed)), [byDay]);
  const hasAllDay = byDay.some((d) => d.allDay.length > 0);
  const nowTop = (minutesOfDay(now) / 60) * HOUR_HEIGHT;
  const single = days.length === 1;
  const gridCols = { gridTemplateColumns: `${GUTTER}px repeat(${days.length}, minmax(0, 1fr))` };

  // Open scrolled to an hour before now (no later than 7 AM), as Google does.
  useEffect(() => {
    if (!gridRef.current) return;
    const hour = Math.max(0, Math.min(new Date().getHours() - 1, 7));
    gridRef.current.scrollTop = Math.max(0, hour * HOUR_HEIGHT - 8);
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Day headers + all-day row */}
      <div className="grid border-b border-gray-200 dark:border-gray-700" style={gridCols}>
        <div
          className="flex items-end justify-end pb-1 pr-2 text-[10px] text-gray-500 dark:text-gray-400"
          title={`Times shown in ${USER_TZ}`}
        >
          {USER_TZ_OFFSET}
        </div>
        {days.map((day) => {
          const isToday = isSameDay(day, today);
          const isPast = day < today;
          return (
            <div key={day.getTime()} className={`flex flex-col py-2 ${single ? "items-start pl-3" : "items-center"}`}>
              <div
                className={`text-[11px] font-medium uppercase tracking-wide ${
                  isToday ? "text-blue-600 dark:text-blue-400" : "text-gray-500 dark:text-gray-400"
                }`}
              >
                {day.toLocaleDateString(undefined, { weekday: "short" })}
              </div>
              <button
                onClick={() => onPickDay(day)}
                className={`mt-1 flex h-11 w-11 items-center justify-center rounded-full text-[26px] transition-colors ${
                  isToday
                    ? "bg-blue-600 text-white hover:bg-blue-700"
                    : isPast
                      ? "text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
                      : "text-gray-800 hover:bg-gray-100 dark:text-gray-100 dark:hover:bg-gray-800"
                }`}
              >
                {day.getDate()}
              </button>
            </div>
          );
        })}

        {hasAllDay && (
          <>
            <div />
            {byDay.map((d, i) => (
              <div key={i} className="min-w-0 space-y-0.5 border-l border-gray-200 px-0.5 pb-1 dark:border-gray-700">
                {d.allDay.map((event) => {
                  const color = eventColor(event);
                  return (
                    <button
                      key={event.id}
                      onClick={(e) => onOpen(event, e.currentTarget)}
                      title={titleOf(event)}
                      className="block w-full truncate rounded px-2 py-0.5 text-left text-xs font-medium hover:brightness-95"
                      style={{ backgroundColor: color.bg, color: color.fg }}
                    >
                      {chipTitle(event, user)}
                    </button>
                  );
                })}
              </div>
            ))}
          </>
        )}
      </div>

      {/* Hours */}
      <div ref={gridRef} className="flex-1 overflow-y-auto" onScroll={onScroll}>
        <div className="relative grid" style={{ ...gridCols, height: 24 * HOUR_HEIGHT }}>
          <div className="relative">
            {HOURS.slice(1).map((hour) => (
              <span
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-[10px] text-gray-500 dark:text-gray-400"
                style={{ top: hour * HOUR_HEIGHT }}
              >
                {formatHour(hour)}
              </span>
            ))}
          </div>

          {days.map((day, dayIndex) => (
            <div key={day.getTime()} className="calendar-hours relative border-l border-gray-200 dark:border-gray-700">
              {placed[dayIndex].map((p) => (
                <TimedChip
                  key={p.event.id}
                  placed={p}
                  user={user}
                  selected={selectedId === p.event.id}
                  narrow={single}
                  onOpen={onOpen}
                />
              ))}

              {isSameDay(day, today) && (
                <div className="pointer-events-none absolute left-0 right-0 z-20" style={{ top: nowTop }}>
                  <div className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full bg-red-500" />
                  <div className="absolute -top-px h-0.5 w-full bg-red-500" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const CHIP_LINE = 15; // text-xs, leading-tight
const CHIP_PAD_Y = 4;

const clampLines = (lines: number) =>
  ({
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: lines,
    overflow: "hidden",
  }) as const;

/**
 * A timed event in the day/week grid. The title gets the room first: it wraps
 * to as many lines as the box holds, and the time gets its own line only when
 * a line is left over. Too short for two lines: title, then time, on one line.
 */
function TimedChip({
  placed: p,
  user,
  selected,
  narrow,
  onOpen,
}: {
  placed: PlacedEvent;
  user: User | null;
  selected: boolean;
  narrow: boolean;
  onOpen: (e: CalendarEvent, el: HTMLElement) => void;
}) {
  const boxHeight = Math.max(p.height - 2, 16);
  const lines = Math.floor((boxHeight - 2 * CHIP_PAD_Y) / CHIP_LINE);
  const oneLine = lines < 2;
  const showLocation = !!p.event.location && lines >= 5;
  const titleLines = Math.max(1, lines - 1 - (showLocation ? 1 : 0));
  const title = chipTitle(p.event, user);
  const range = formatRange(p.start, p.end);
  const color = eventColor(p.event);

  return (
    <button
      onClick={(e) => onOpen(p.event, e.currentTarget)}
      title={`${titleOf(p.event)}\n${range}${p.event.location ? `\n${p.event.location}` : ""}`}
      className={`absolute overflow-hidden rounded-md px-1.5 text-left text-xs leading-tight ring-1 ring-white transition-shadow hover:z-10 hover:shadow-md dark:ring-gray-900 ${
        oneLine ? "flex items-center gap-1" : "py-1"
      } ${selected ? "z-10 shadow-lg" : ""}`}
      style={{
        top: p.top + 1,
        height: boxHeight,
        left: `calc(${(p.col / p.cols) * 100}% + 1px)`,
        width: `calc(${100 / p.cols}% - ${narrow ? 12 : 6}px)`,
        backgroundColor: color.bg,
        color: color.fg,
      }}
    >
      {oneLine ? (
        <>
          <span className="min-w-0 truncate font-medium">{title}</span>
          <span className="min-w-0 shrink-[100] truncate text-[11px] opacity-90">{formatTime(p.start)}</span>
        </>
      ) : (
        <>
          <div className="font-medium [overflow-wrap:anywhere]" style={clampLines(titleLines)}>
            {title}
          </div>
          <div className="truncate text-[11px] opacity-90">{range}</div>
          {showLocation && <div className="truncate text-[11px] opacity-80">{p.event.location}</div>}
        </>
      )}
    </button>
  );
}

// ---------- month ----------

const CHIP_HEIGHT = 22;
const CELL_HEADER = 30;

function MonthGrid({
  days,
  month,
  byDay,
  today,
  user,
  onOpen,
  onPickDay,
}: {
  days: Date[];
  month: number;
  byDay: DayEvents[];
  today: Date;
  user: User | null;
  onOpen: (e: CalendarEvent, el: HTMLElement) => void;
  onPickDay: (d: Date) => void;
}) {
  const rows = days.length / 7;
  const gridRef = useRef<HTMLDivElement>(null);
  const [rowHeight, setRowHeight] = useState(120);

  // Fit as many events in a day as its cell has room for, then "N more".
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setRowHeight(el.clientHeight / rows));
    observer.observe(el);
    return () => observer.disconnect();
  }, [rows]);
  const maxChips = Math.max(1, Math.floor((rowHeight - CELL_HEADER - 4) / CHIP_HEIGHT));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid grid-cols-7">
        {days.slice(0, 7).map((d) => (
          <div
            key={d.getDay()}
            className="border-l border-gray-200 pt-2 text-center text-[11px] font-medium uppercase tracking-wide text-gray-500 first:border-l-0 dark:border-gray-700 dark:text-gray-400"
          >
            {d.toLocaleDateString(undefined, { weekday: "short" })}
          </div>
        ))}
      </div>
      <div
        ref={gridRef}
        className="grid min-h-0 flex-1 grid-cols-7"
        style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
      >
        {days.map((day, i) => {
          const { allDay, timed } = byDay[i];
          const all = [...allDay, ...timed];
          const overflow = all.length > maxChips;
          const shown = overflow ? all.slice(0, maxChips - 1) : all;
          const isToday = isSameDay(day, today);
          const outside = day.getMonth() !== month;
          const label =
            day.getDate() === 1 ? day.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : day.getDate();
          return (
            <div
              key={day.getTime()}
              className={`min-w-0 overflow-hidden border-gray-200 dark:border-gray-700 ${i % 7 ? "border-l" : ""} ${
                i < days.length - 7 ? "border-b" : ""
              }`}
            >
              <div className="flex justify-center pt-1" style={{ height: CELL_HEADER }}>
                <button
                  onClick={() => onPickDay(day)}
                  className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-medium transition-colors ${
                    isToday
                      ? "bg-blue-600 text-white hover:bg-blue-700"
                      : outside
                        ? "text-gray-400 hover:bg-gray-100 dark:text-gray-500 dark:hover:bg-gray-800"
                        : "text-gray-800 hover:bg-gray-100 dark:text-gray-100 dark:hover:bg-gray-800"
                  }`}
                >
                  {label}
                </button>
              </div>
              <div className="space-y-px px-1">
                {shown.map((event) => {
                  const color = eventColor(event);
                  return isAllDay(event) ? (
                    <button
                      key={event.id}
                      onClick={(e) => onOpen(event, e.currentTarget)}
                      title={titleOf(event)}
                      className="block w-full truncate rounded px-2 text-left text-xs font-medium hover:brightness-95"
                      style={{
                        backgroundColor: color.bg,
                        color: color.fg,
                        height: CHIP_HEIGHT - 1,
                        lineHeight: `${CHIP_HEIGHT - 1}px`,
                      }}
                    >
                      {chipTitle(event, user)}
                    </button>
                  ) : (
                    <button
                      key={event.id}
                      onClick={(e) => onOpen(event, e.currentTarget)}
                      title={`${titleOf(event)} · ${formatRange(new Date(event.start.dateTime!), new Date(event.end.dateTime!))}`}
                      className="flex w-full min-w-0 items-center gap-1.5 rounded px-1.5 text-left text-xs text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                      style={{ height: CHIP_HEIGHT - 1 }}
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color.bg }} />
                      {/* Title first: it keeps its room, the time gives way. */}
                      <span className="min-w-0 truncate font-medium">{chipTitle(event, user)}</span>
                      <span className="min-w-0 shrink-[100] truncate text-gray-500 dark:text-gray-400">
                        {formatTime(new Date(event.start.dateTime!))}
                      </span>
                    </button>
                  );
                })}
                {overflow && (
                  <button
                    onClick={() => onPickDay(day)}
                    className="w-full rounded px-1.5 text-left text-xs font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                    style={{ height: CHIP_HEIGHT - 1 }}
                  >
                    {all.length - shown.length} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- event details ----------

function EventPopover({ selected, onClose }: { selected: Selected; onClose: () => void }) {
  const { event, rect } = selected;
  const margin = 8;
  const width = Math.min(360, window.innerWidth - 2 * margin);
  const fitsRight = rect.right + margin + width < window.innerWidth;
  const left = fitsRight
    ? rect.right + margin
    : Math.max(margin, Math.min(rect.left - margin - width, window.innerWidth - width - margin));
  const top = Math.max(margin, Math.min(rect.top, window.innerHeight - 280));

  const allDay = isAllDay(event);
  const start = new Date(allDay ? event.start.date + "T00:00:00" : event.start.dateTime!);
  const end = allDay ? null : new Date(event.end.dateTime!);
  const eventTz = event.start.timeZone;

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} />
      <div
        role="dialog"
        aria-label={titleOf(event)}
        className="fixed z-40 rounded-2xl bg-[#f0f4f9] p-4 text-sm shadow-[0_8px_28px_rgba(0,0,0,0.22)] dark:bg-gray-800"
        style={{ left, top, width }}
      >
        <div className="mb-1 flex items-center justify-end gap-1">
          {event.htmlLink && (
            <a
              href={event.htmlLink}
              target="_blank"
              rel="noreferrer"
              className="rounded-full px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-gray-700"
            >
              Open in Google Calendar
            </a>
          )}
          <button onClick={onClose} className={`${iconButton} !h-8 !w-8`} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="flex gap-4">
          <div className="mt-2 h-4 w-4 shrink-0 rounded" style={{ backgroundColor: eventColor(event).bg }} />
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <div className="break-words text-[22px] leading-snug text-gray-900 dark:text-white">{titleOf(event)}</div>
              <div className="mt-0.5 text-gray-700 dark:text-gray-300">
                {start.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
                {end && <> · {formatRange(start, end)}</>}
              </div>
              {!allDay && (
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  Your time ({USER_TZ})
                  {eventTz && eventTz !== USER_TZ && <> · event is set in {eventTz}</>}
                </div>
              )}
            </div>
            {event.location && (
              <div className="break-words text-gray-700 dark:text-gray-200">📍 {event.location}</div>
            )}
            {event.description && (
              <div className="max-h-32 overflow-y-auto whitespace-pre-line break-words text-gray-600 dark:text-gray-300">
                {event.description.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
