/**
 * The assistant sometimes repeats the same date heading within one itinerary
 * reply (e.g. "**Dec 27, 2026**" twice). This merges the items under a
 * repeated date heading into the first section with that date, preserving
 * order. It runs at render time, so it also fixes previously saved messages
 * and partial text while streaming.
 */

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const MONTH_RE =
  "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const WEEKDAY_RE =
  "(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|nesday|sday|urday|rsday)?\\.?";
const DAY_RE = "(\\d{1,2})(?:st|nd|rd|th)?";
const YEAR_RE = "(\\d{4})";

// "Dec 27", "December 27th, 2026", "Saturday, Dec 27"
const MONTH_FIRST = new RegExp(
  `^(?:${WEEKDAY_RE},?\\s+)?${MONTH_RE}\\s+${DAY_RE}(?:,?\\s+${YEAR_RE})?$`,
  "i",
);
// "27 December 2026", "Sat 27th of Dec"
const DAY_FIRST = new RegExp(
  `^(?:${WEEKDAY_RE},?\\s+)?${DAY_RE}(?:\\s+of)?\\s+${MONTH_RE},?(?:\\s+${YEAR_RE})?$`,
  "i",
);
// "2026-12-27"
const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
// "Day 2 – Dec 27", "Day 2: Dec 27", "Day 2 (Dec 27)"
const DAY_N_PREFIX = /^day\s+\d+\s*(?:[-–—:|,.]\s*)?/i;

const LIST_ITEM = /^\s*(?:[*+-]|\d+[.)])\s+/;
const FENCE = /^\s*(```|~~~)/;

/** Strip markdown heading/emphasis wrappers and a trailing colon. */
function stripWrappers(line: string): string {
  let s = line.trim();
  for (;;) {
    const before = s;
    s = s.replace(/^#{1,6}\s+/, "");
    s = s.replace(/:$/, "").trim();
    const m = s.match(/^(\*\*|__|\*|_)(.*)\1$/);
    if (m) s = m[2].trim();
    if (s === before) return s;
  }
}

/** Returns a normalized date key if `line` is a date-only heading, else null. */
export function dateHeadingKey(line: string): string | null {
  if (LIST_ITEM.test(line)) return null;
  let s = stripWrappers(line);
  if (!s || s.length > 60) return null;

  const dayN = s.match(DAY_N_PREFIX);
  if (dayN) {
    s = s.slice(dayN[0].length).trim();
    const paren = s.match(/^\((.*)\)$/);
    if (paren) s = paren[1].trim();
    s = stripWrappers(s);
  }

  let month: number | undefined;
  let day: number | undefined;
  let year: string | undefined;

  let m = s.match(MONTH_FIRST);
  if (m) {
    month = MONTHS[m[1].slice(0, 3).toLowerCase()];
    day = Number(m[2]);
    year = m[3];
  } else if ((m = s.match(DAY_FIRST))) {
    day = Number(m[1]);
    month = MONTHS[m[2].slice(0, 3).toLowerCase()];
    year = m[3];
  } else if ((m = s.match(ISO))) {
    year = m[1];
    month = Number(m[2]);
    day = Number(m[3]);
  } else {
    return null;
  }

  if (!month || month > 12 || !day || day < 1 || day > 31) return null;
  return `${month}-${day}-${year ?? ""}`;
}

function isBlank(line: string): boolean {
  return line.trim() === "";
}

function trimBlankLines(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && isBlank(lines[start])) start++;
  while (end > start && isBlank(lines[end - 1])) end--;
  return lines.slice(start, end);
}

interface Section {
  heading: string;
  key: string;
  /** Whether the heading was immediately followed by content (no blank line). */
  tight: boolean;
  body: string[];
  trailer: string[];
}

/**
 * Split the lines that follow a date heading into the section's own body and
 * a trailer that is not part of the day (e.g. a closing "Please note…" or
 * "Let me know…" paragraph).
 *
 * Rule: once the section has had at least one list item, the first
 * non-indented, non-list line that starts a new paragraph (i.e. follows a
 * blank line) ends the body. If the section has no list items at all, its
 * body is just the first paragraph. Everything from that point up to the
 * next date heading is the trailer, which always stays in its original
 * position and is never moved into a merged section.
 */
function splitBody(raw: string[]): { body: string[]; trailer: string[] } {
  let sawList = false;
  let sawContent = false;
  let prevBlank = true;
  let inFence = false;
  for (let i = 0; i < raw.length; i++) {
    const line = raw[i];
    if (FENCE.test(line)) inFence = !inFence;
    if (inFence) {
      sawContent = true;
      prevBlank = false;
      continue;
    }
    if (isBlank(line)) {
      prevBlank = true;
      continue;
    }
    const indented = /^\s/.test(line);
    if (LIST_ITEM.test(line)) {
      sawList = true;
    } else if (!indented && prevBlank && (sawList || sawContent)) {
      return { body: raw.slice(0, i), trailer: raw.slice(i) };
    }
    sawContent = true;
    prevBlank = false;
  }
  return { body: raw, trailer: [] };
}

function isListLike(line: string): boolean {
  return LIST_ITEM.test(line) || /^\s+\S/.test(line);
}

export function mergeDuplicateDateSections(markdown: string): string {
  try {
    return mergeImpl(markdown);
  } catch {
    return markdown;
  }
}

function mergeImpl(markdown: string): string {
  if (!markdown) return markdown;
  const eol = markdown.includes("\r\n") ? "\r\n" : "\n";
  const lines = markdown.split(/\r?\n/);

  // Locate date headings (ignoring anything inside fenced code blocks).
  const headings: { index: number; key: string }[] = [];
  let inFence = false;
  lines.forEach((line, index) => {
    if (FENCE.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    const key = dateHeadingKey(line);
    if (key) headings.push({ index, key });
  });

  const keys = headings.map((h) => h.key);
  if (new Set(keys).size === keys.length) return markdown;

  const sections: Section[] = headings.map((h, i) => {
    const end = i + 1 < headings.length ? headings[i + 1].index : lines.length;
    const raw = lines.slice(h.index + 1, end);
    const { body, trailer } = splitBody(raw);
    return {
      heading: lines[h.index],
      key: h.key,
      tight: raw.length > 0 && !isBlank(raw[0]),
      body: trimBlankLines(body),
      trailer: trimBlankLines(trailer),
    };
  });

  // Merge bodies of repeated dates into the first section with that date.
  const firstByKey = new Map<string, Section>();
  const merged = new Map<Section, string[]>();
  for (const section of sections) {
    const first = firstByKey.get(section.key);
    if (!first) {
      firstByKey.set(section.key, section);
      merged.set(section, [...section.body]);
      continue;
    }
    const target = merged.get(first)!;
    if (section.body.length === 0) continue;
    if (target.length > 0) {
      const last = target[target.length - 1];
      // Keep consecutive list items in one list; otherwise separate paragraphs.
      if (!(isListLike(last) && LIST_ITEM.test(section.body[0]))) {
        target.push("");
      }
    }
    target.push(...section.body);
  }

  const chunks: string[] = [];
  const prefix = trimBlankLines(lines.slice(0, headings[0].index));
  if (prefix.length) chunks.push(prefix.join(eol));
  for (const section of sections) {
    const body = merged.get(section);
    if (body) {
      if (body.length === 0) {
        chunks.push(section.heading);
      } else {
        const sep = section.tight ? eol : eol + eol;
        chunks.push(section.heading + sep + body.join(eol));
      }
    }
    if (section.trailer.length) chunks.push(section.trailer.join(eol));
  }

  const trailingNewline = /\r?\n$/.test(markdown) ? eol : "";
  return chunks.join(eol + eol) + trailingNewline;
}
