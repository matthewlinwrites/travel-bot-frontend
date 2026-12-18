/**
 * Detects itinerary-style list items in assistant markdown and extracts
 * structured fields (time, title, location, details) so they can be rendered
 * as cards. Pure string logic: no React, no DOM.
 *
 * The model's formatting varies a lot, e.g.:
 *   * Go shopping at Narita Airport (10:00 AM - 1:00 PM JST)
 *       + Location: Narita International Airport
 *   * 10:00 AM – Visit Senso-ji
 *   * **9:00 AM:** Breakfast at Tsukiji
 *   1. Morning: Meiji Shrine
 */

export interface ItineraryDetail {
  /** Empty string for unlabelled sub-items. */
  label: string;
  value: string;
}

export interface ItineraryItem {
  time?: string;
  title: string;
  location?: string;
  details: ItineraryDetail[];
}

const LOCATION_LABELS = new Set([
  "location",
  "address",
  "where",
  "venue",
  "place",
]);
const TIME_LABELS = new Set(["time", "when", "hours", "schedule"]);

// A single clock time: "10", "10am", "10:30", "10:30 PM", "10.30pm", "noon".
const CLOCK = String.raw`(?:\d{1,2}(?:[:.]\d{2})?\s*(?:[AaPp]\.?\s?[Mm]\.?)?|[Nn]oon|[Mm]idnight)`;
// A clock time that is unambiguously a time (has minutes or AM/PM).
const STRICT_CLOCK = String.raw`(?:\d{1,2}[:.]\d{2}\s*(?:[AaPp]\.?\s?[Mm]\.?)?|\d{1,2}\s*[AaPp]\.?\s?[Mm]\.?|[Nn]oon|[Mm]idnight)`;
const DASH = String.raw`\s*(?:-|–|—|[Tt]o)\s*`;
// Case-sensitive on purpose so ordinary words aren't mistaken for zones.
const TZ = String.raw`(?:\s+(?:(?!(?:AM|PM)\b)[A-Z]{2,5}|UTC[+-]\d{1,2}|GMT[+-]\d{1,2}))?`;
// A time or time range where at least one end is unambiguous.
const TIME_RANGE = String.raw`(?:${CLOCK}${DASH}${STRICT_CLOCK}|${STRICT_CLOCK}(?:${DASH}${CLOCK})?)${TZ}`;

const PERIODS = String.raw`(?:early\s+morning|morning|late\s+morning|midday|noon|afternoon|late\s+afternoon|evening|night|late\s+night|all\s+day|full\s+day|half\s+day)`;

const SEP = String.raw`\s*(?::|-|–|—|\|)\s*`;

// "10:00 AM – Visit Senso-ji", "9:00 AM: Breakfast", "10:00-11:30: Foo"
const LEADING_TIME_RE = new RegExp(String.raw`^(${TIME_RANGE})${SEP}(.+)$`);
// "Morning: Meiji Shrine"
const LEADING_PERIOD_RE = new RegExp(String.raw`^(${PERIODS})${SEP}(.+)$`, "i");
// "Go shopping (10:00 AM - 1:00 PM JST)"
const PAREN_TIME_RE = new RegExp(String.raw`\s*\((${TIME_RANGE})\)\s*`);
// "Visit Senso-ji – 10:00 AM"
const TRAILING_TIME_RE = new RegExp(
  String.raw`^(.+?)\s+(?:-|–|—|@|at|[Aa]round)\s+(${TIME_RANGE})\s*$`,
);
// "Label: value" (label is short, value non-empty)
const LABEL_RE = /^([A-Za-z][A-Za-z ]{0,20}?)\s*:\s*(.+)$/;

const MERIDIEM_RE = /([AaPp])\.?\s?[Mm]\.?$/;

interface Clock {
  h: number;
  m: number;
  meridiem?: "AM" | "PM";
  word?: string;
}

function parseClock(raw: string): Clock | null {
  const s = raw.trim();
  if (/^noon$/i.test(s)) return { h: 12, m: 0, meridiem: "PM", word: "Noon" };
  if (/^midnight$/i.test(s))
    return { h: 12, m: 0, meridiem: "AM", word: "Midnight" };
  const match = /^(\d{1,2})(?:[:.](\d{2}))?\s*(.*)$/.exec(s);
  if (!match) return null;
  const h = Number(match[1]);
  const m = match[2] ? Number(match[2]) : 0;
  const mer = MERIDIEM_RE.exec(match[3] ?? "");
  if (match[3] && !mer) return null;
  if (h > 23 || m > 59) return null;
  if (mer) {
    if (h < 1 || h > 12) return null;
    return { h, m, meridiem: mer[1].toUpperCase() === "A" ? "AM" : "PM" };
  }
  // 24-hour clock: convert to 12-hour with a meridiem when unambiguous.
  if (h === 0) return { h: 12, m, meridiem: "AM" };
  if (h >= 13) return { h: h - 12, m, meridiem: "PM" };
  return { h, m };
}

function formatClock(c: Clock): string {
  if (c.word) return c.word;
  const mm = String(c.m).padStart(2, "0");
  return c.meridiem ? `${c.h}:${mm} ${c.meridiem}` : `${c.h}:${mm}`;
}

/**
 * Normalize a time or time range to one consistent format:
 * "10:00 AM – 1:00 PM JST". Unparseable input is returned trimmed.
 */
export function normalizeTime(raw: string): string {
  const text = raw.trim().replace(/\s+/g, " ");
  if (new RegExp(String.raw`^${PERIODS}$`, "i").test(text)) {
    return text.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  const tzMatch = new RegExp(String.raw`^(.*?)(${TZ})$`).exec(text);
  const body = tzMatch ? tzMatch[1] : text;
  const tz = tzMatch ? tzMatch[2].trim() : "";
  const parts = body.split(/\s*(?:-|–|—|\bto\b)\s*/i).filter(Boolean);
  if (parts.length < 1 || parts.length > 2) return text;
  const clocks = parts.map(parseClock);
  if (clocks.some((c) => c === null)) return text;
  const [start, end] = clocks as Clock[];
  if (end) {
    // "1 - 2pm" → both PM; "11 - 1pm" → 11 AM. Infer the missing meridiem.
    if (!start.meridiem && end.meridiem) {
      const startH = start.h % 12;
      const endH = end.h % 12;
      start.meridiem =
        startH > endH && end.meridiem === "PM" ? "AM" : end.meridiem;
    } else if (start.meridiem && !end.meridiem) {
      end.meridiem = start.meridiem;
    }
  }
  const out = end
    ? `${formatClock(start)} – ${formatClock(end)}`
    : formatClock(start);
  return tz ? `${out} ${tz}` : out;
}

function cleanTitle(title: string): string {
  return title
    .replace(/\s+/g, " ")
    .replace(/^[\s:–—\-|,]+|[\s:–—\-|,]+$/g, "")
    .trim();
}

/**
 * Decide whether a list item is an itinerary item and, if so, extract its
 * fields. Returns null for ordinary bullets (tips, packing lists, partial
 * streaming text that doesn't qualify yet).
 *
 * @param text     Plain text of the item itself (excluding nested lists).
 * @param subItems Plain text of each nested sub-item.
 */
export function parseItineraryItem(
  text: string,
  subItems: string[] = [],
): ItineraryItem | null {
  let title = text.replace(/\s+/g, " ").trim();
  if (!title) return null;

  let time: string | undefined;
  let location: string | undefined;
  const details: ItineraryDetail[] = [];

  let m: RegExpExecArray | null;
  if ((m = LEADING_TIME_RE.exec(title))) {
    time = normalizeTime(m[1]);
    title = m[2];
  } else if ((m = LEADING_PERIOD_RE.exec(title))) {
    time = normalizeTime(m[1]);
    title = m[2];
  } else if ((m = PAREN_TIME_RE.exec(title))) {
    time = normalizeTime(m[1]);
    title = title.slice(0, m.index) + " " + title.slice(m.index + m[0].length);
  } else if ((m = TRAILING_TIME_RE.exec(title))) {
    time = normalizeTime(m[2]);
    title = m[1];
  }

  for (const raw of subItems) {
    const sub = raw.replace(/\s+/g, " ").trim();
    if (!sub) continue;
    const lm = LABEL_RE.exec(sub);
    if (lm) {
      const label = lm[1].trim();
      const value = lm[2].trim();
      const key = label.toLowerCase();
      if (LOCATION_LABELS.has(key) && !location) {
        location = value;
        continue;
      }
      if (TIME_LABELS.has(key) && !time) {
        time = normalizeTime(value);
        continue;
      }
      details.push({ label, value });
    } else {
      details.push({ label: "", value: sub });
    }
  }

  title = cleanTitle(title);
  if (!title) return null;
  if (!time && !location) return null;
  return { time, title, location, details };
}

/**
 * Whether a list should render as itinerary cards: at least half of its
 * items (and at least one) parse as itinerary items.
 */
export function isItineraryList(items: (ItineraryItem | null)[]): boolean {
  if (items.length === 0) return false;
  const hits = items.filter(Boolean).length;
  return hits > 0 && hits * 2 >= items.length;
}
