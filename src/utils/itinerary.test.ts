/**
 * Dependency-free tests for the itinerary parser.
 * Run with: node --experimental-strip-types src/utils/itinerary.test.ts
 */
import {
  isItineraryList,
  normalizeTime,
  parseItineraryItem,
  type ItineraryItem,
} from "./itinerary.ts";

let failures = 0;
let passes = 0;

function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passes++;
    console.log(`ok   ${name}`);
  } else {
    failures++;
    console.log(`FAIL ${name}\n     expected ${e}\n     actual   ${a}`);
  }
}

function item(
  partial: Partial<ItineraryItem> & { title: string },
): ItineraryItem {
  return {
    time: partial.time,
    title: partial.title,
    location: partial.location,
    details: partial.details ?? [],
  };
}

// --- Itinerary variants -----------------------------------------------------

check(
  "parenthesized time range + Location sub-item",
  parseItineraryItem("Go shopping at Narita Airport (10:00 AM - 1:00 PM JST)", [
    "Location: Narita International Airport",
  ]),
  item({
    time: "10:00 AM – 1:00 PM JST",
    title: "Go shopping at Narita Airport",
    location: "Narita International Airport",
  }),
);

check(
  "Address + Time sub-items",
  parseItineraryItem("Relax and rejuvenate with a massage at ARONA SPA", [
    "Address: Japan, 150-0042 Tokyo, Shibuya, Udagawachō, 30-12-13",
    "Time: 3:00 PM - 5:00 PM JST",
  ]),
  item({
    time: "3:00 PM – 5:00 PM JST",
    title: "Relax and rejuvenate with a massage at ARONA SPA",
    location: "Japan, 150-0042 Tokyo, Shibuya, Udagawachō, 30-12-13",
  }),
);

check(
  "leading time with en dash",
  parseItineraryItem("10:00 AM – Visit Senso-ji"),
  item({ time: "10:00 AM", title: "Visit Senso-ji" }),
);

check(
  "leading bold time with colon (markdown already stripped)",
  parseItineraryItem("9:00 AM: Breakfast at Tsukiji"),
  item({ time: "9:00 AM", title: "Breakfast at Tsukiji" }),
);

check(
  "period of day",
  parseItineraryItem("Morning: Meiji Shrine"),
  item({ time: "Morning", title: "Meiji Shrine" }),
);

check(
  "Where / When / Cost / Tip sub-items",
  parseItineraryItem("Dinner at Ichiran", [
    "Where: Shibuya",
    "When: 7pm",
    "Cost: ¥1,500",
    "Tip: Go early to avoid the line",
  ]),
  item({
    time: "7:00 PM",
    title: "Dinner at Ichiran",
    location: "Shibuya",
    details: [
      { label: "Cost", value: "¥1,500" },
      { label: "Tip", value: "Go early to avoid the line" },
    ],
  }),
);

check(
  "trailing time",
  parseItineraryItem("Sunset at Victoria Peak – 6:30 PM"),
  item({ time: "6:30 PM", title: "Sunset at Victoria Peak" }),
);

check(
  "leading range without meridiem on start",
  parseItineraryItem("1 - 2pm: Lunch in Ginza"),
  item({ time: "1:00 PM – 2:00 PM", title: "Lunch in Ginza" }),
);

check(
  "24h leading range",
  parseItineraryItem("14:00-16:30 | teamLab Planets"),
  item({ time: "2:00 PM – 4:30 PM", title: "teamLab Planets" }),
);

check(
  "location only qualifies",
  parseItineraryItem("Shibuya Crossing", ["Location: Shibuya, Tokyo"]),
  item({ title: "Shibuya Crossing", location: "Shibuya, Tokyo" }),
);

// --- normalizeTime --------------------------------------------------------

check(
  "normalize 11am - 12pm",
  normalizeTime("11am - 12pm"),
  "11:00 AM – 12:00 PM",
);
check(
  "normalize 10:30 - 11:30am",
  normalizeTime("10:30 - 11:30am"),
  "10:30 AM – 11:30 AM",
);
check("normalize 11 - 1pm", normalizeTime("11 - 1pm"), "11:00 AM – 1:00 PM");
check("normalize noon", normalizeTime("noon"), "Noon");
check(
  "normalize garbage passthrough",
  normalizeTime("after lunch"),
  "after lunch",
);

// --- Non-itinerary lists ---------------------------------------------------

const packing = [
  "Passport",
  "Comfortable walking shoes",
  "Portable charger",
  "Umbrella",
].map((t) => parseItineraryItem(t));
check("packing list items are not itinerary", packing, [
  null,
  null,
  null,
  null,
]);
check("packing list is not an itinerary list", isItineraryList(packing), false);

const tips = [
  "Get a Suica card for trains",
  "Most shops close at 8 PM on Sundays", // stray time in a tip
  "Tipping is not customary",
  "Carry cash: many small restaurants don't take cards",
].map((t) => parseItineraryItem(t));
check(
  "tips list with one stray time is not an itinerary list",
  isItineraryList(tips),
  false,
);
check("tip with a label-like colon is not itinerary", tips[3], null);

check(
  "'10 things to do: ...' is not a time",
  parseItineraryItem("10 things to do: see below"),
  null,
);
check(
  "'2-3 days: Kyoto' is not a time",
  parseItineraryItem("2-3 days: Kyoto"),
  null,
);
check("empty text", parseItineraryItem(""), null);

// --- Partial / streaming input --------------------------------------------

check(
  "partial paren time",
  parseItineraryItem("Go shopping at Narita Airport (10:00 AM - 1:"),
  null,
);
check("partial title only", parseItineraryItem("Go shop"), null);
check(
  "partial sub-item label",
  parseItineraryItem("Relax at ARONA SPA", ["Addre"]),
  null,
);
check("time only, no title yet", parseItineraryItem("10:00 AM – "), null);

check(
  "list with mostly itinerary items qualifies",
  isItineraryList([
    parseItineraryItem("9:00 AM: Breakfast"),
    parseItineraryItem("10:00 AM – Visit Senso-ji"),
    parseItineraryItem("Free time"),
  ]),
  true,
);

console.log(`\n${passes} passed, ${failures} failed`);
if (failures > 0)
  throw new Error(`${failures} itinerary parser test(s) failed`);
