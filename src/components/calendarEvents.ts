// Pure helpers for the calendar view: time labels, event colors and chip
// titles. No React here, so they can be checked with plain Node.

import type { CalendarEvent } from "../api/google";

// ---------- time ----------

/** "9 AM", "9:30 AM": minutes only when non-zero, AM/PM always. */
export function formatTime(d: Date): string {
  const h = d.getHours() % 12 || 12;
  const m = d.getMinutes();
  const suffix = d.getHours() < 12 ? "AM" : "PM";
  return m ? `${h}:${String(m).padStart(2, "0")} ${suffix}` : `${h} ${suffix}`;
}

/** "11 AM – 12 PM", "10:30 AM – 11:30 AM": both ends always carry AM/PM. */
export function formatRange(start: Date, end: Date): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

// ---------- colors ----------

export interface EventColor {
  /** Chip fill. */
  bg: string;
  /** Text on the chip: chosen for contrast, so it reads in light and dark mode. */
  fg: string;
}

export type EventCategory = "work" | "travel" | "food" | "entertainment" | "wellness" | "default";

// Google Calendar's event colors, by colorId: used when the event has one.
export const GOOGLE_COLORS: Record<string, string> = {
  "1": "#7986cb", // Lavender
  "2": "#33b679", // Sage
  "3": "#8e24aa", // Grape
  "4": "#e67c73", // Flamingo
  "5": "#f6bf26", // Banana
  "6": "#f4511e", // Tangerine
  "7": "#039be5", // Peacock
  "8": "#616161", // Graphite
  "9": "#3f51b5", // Blueberry
  "10": "#0b8043", // Basil
  "11": "#d50000", // Tomato
};

// Our own colors, by category, for events without a colorId. Each is dark
// enough for white text at 12px (WCAG AA, 4.5:1), and the hues are far apart.
export const CATEGORY_COLORS: Record<EventCategory, string> = {
  default: "#0277bd", // sky (Peacock, deepened for contrast)
  work: "#3949ab", // indigo
  travel: "#00796b", // teal
  food: "#c2410c", // orange
  entertainment: "#ad1457", // magenta
  wellness: "#2e7d32", // green
};

const CATEGORY_KEYWORDS: [Exclude<EventCategory, "default">, RegExp][] = [
  ["work", /\b(interviews?|calls?|meetings?|sync|standup|stand-up|1:1|one-on-one|review|onboarding|zoom)\b/i],
  ["travel", /\b(flights?|fly|train|airport|hotel|check[- ]?in|check[- ]?out|airbnb|layover|bus|ferry)\b/i],
  ["food", /\b(dinner|lunch|breakfast|brunch|coffee|restaurant|drinks|happy hour)\b/i],
  ["entertainment", /\b(movies?|film|concert|show|theat(?:er|re)|game|museum|festival|party)\b/i],
  ["wellness", /\b(gym|run|running|yoga|massage|spa|workout|pilates|climbing|swim)\b/i],
];

/** Guess what an event is from its title; "default" when nothing matches. */
export function categorize(summary: string): EventCategory {
  for (const [category, re] of CATEGORY_KEYWORDS) if (re.test(summary)) return category;
  return "default";
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const LIGHT_TEXT = "#ffffff";
const DARK_TEXT = "#1f1f1f";

/** Whichever of white or near-black text reads better on the fill. */
export function textOn(bg: string): string {
  return contrast(bg, LIGHT_TEXT) >= contrast(bg, DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT;
}

/** Google's colorId when set, otherwise a color for the event's category. */
export function eventColor(event: Pick<CalendarEvent, "colorId" | "summary">): EventColor {
  const bg = (event.colorId && GOOGLE_COLORS[event.colorId]) || CATEGORY_COLORS[categorize(event.summary ?? "")];
  return { bg, fg: textOn(bg) };
}

// ---------- titles ----------

export function titleOf(event: Pick<CalendarEvent, "summary">): string {
  return event.summary?.trim() || "(No title)";
}

interface NamedUser {
  display_name?: string;
  email?: string;
}

const capitalize = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

/**
 * The names the user may appear as in event titles: their display name, the
 * event's own "self" attendee/organizer name, and their email's local part
 * when it looks like a name ("matthew.lin" → "Matthew Lin").
 */
export function ownNames(
  user: NamedUser | null | undefined,
  event?: Pick<CalendarEvent, "attendees" | "organizer">
): string[] {
  const names: string[] = [];
  if (user?.display_name?.trim()) names.push(user.display_name.trim());
  for (const person of [...(event?.attendees ?? []), event?.organizer]) {
    if (person?.self && person.displayName?.trim()) names.push(person.displayName.trim());
  }
  const local = user?.email?.split("@")[0] ?? "";
  if (/^[a-z]{2,}(?:[._-][a-z]{2,})+$/i.test(local)) {
    names.push(local.split(/[._-]/).map(capitalize).join(" "));
  }
  return [...new Set(names)];
}

const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);

/** "Matt" ~ "Matthew": equal, or one is a prefix of the other, at least 3 letters. */
function sameFirstName(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 3 && long.startsWith(short);
}

/** Is this piece of a title one of the user's names ("Matt", "Matt Lin", "Matthew Lin")? */
function isOwnName(piece: string, names: string[]): boolean {
  const got = words(piece);
  if (!got.length) return false;
  return names.some((name) => {
    const want = words(name);
    if (!want.length || !sameFirstName(got[0], want[0])) return false;
    // A first name alone, or with the rest of the name exactly.
    return got.length === 1 || got.slice(1).join(" ") === want.slice(1).join(" ");
  });
}

// " and ", " & ", " <> ", " / ", " x ", ", "
const JOINER = /\s+(?:and|&|<>|\/|x)\s+|\s*,\s+/gi;

/**
 * Drop the user's own name from either end of a title, since it's their
 * calendar: "Matthew Lin and Austin Burgess" → "Austin Burgess". Never
 * returns an empty title.
 */
export function stripOwnName(title: string, names: string[]): string {
  if (!names.length) return title;
  const joiners = [...title.matchAll(JOINER)];
  if (!joiners.length) return title;
  let result = title;

  const first = joiners[0];
  if (isOwnName(title.slice(0, first.index), names)) {
    result = title.slice(first.index + first[0].length);
  }
  const last = joiners[joiners.length - 1];
  const lastEnd = last.index + last[0].length;
  // Only if it's a different joiner than the one already used, or nothing was stripped.
  if ((result === title || last !== first) && isOwnName(title.slice(lastEnd), names)) {
    const cutFrom = result === title ? 0 : first.index + first[0].length;
    result = title.slice(cutFrom, last.index);
  }
  result = result.trim();
  return result || title;
}

/** The title to show on a chip: the user's own name taken out. */
export function chipTitle(event: CalendarEvent, user: NamedUser | null | undefined): string {
  return stripOwnName(titleOf(event), ownNames(user, event));
}
