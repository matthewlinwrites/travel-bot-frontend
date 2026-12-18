// Dependency-free test script. Run with:
//   node --experimental-strip-types src/utils/mergeDateSections.test.ts
// (Uses no Node APIs so it stays type-clean under the app tsconfig.)
import { dateHeadingKey, mergeDuplicateDateSections } from "./mergeDateSections.ts";

let failures = 0;
function check(name: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) {
    console.log("  expected:", JSON.stringify(expected));
    console.log("  actual:  ", JSON.stringify(actual));
  }
}

const example = `Here's your updated itinerary:

**Dec 26, 2026**

* Arrived at Narita Airport (2:30 PM JST)

**Dec 27, 2026**

* Go shopping at Narita Airport (10:00 AM - 1:00 PM JST)
    + Location: Narita International Airport

**Dec 27, 2026**

* Relax and rejuvenate with a massage at ARONA SPA
    + Time: 3:00 PM - 5:00 PM JST

Please note that I've added the massage for December 27th. Let me know if you'd like changes!`;

check(
  "example: duplicate Dec 27 merged, closing paragraph stays last",
  mergeDuplicateDateSections(example),
  `Here's your updated itinerary:

**Dec 26, 2026**

* Arrived at Narita Airport (2:30 PM JST)

**Dec 27, 2026**

* Go shopping at Narita Airport (10:00 AM - 1:00 PM JST)
    + Location: Narita International Airport
* Relax and rejuvenate with a massage at ARONA SPA
    + Time: 3:00 PM - 5:00 PM JST

Please note that I've added the massage for December 27th. Let me know if you'd like changes!`,
);

const noDup = `**Dec 26, 2026**

* A

**Dec 27, 2026**

* B

Let me know!
`;
check("no duplicates: byte-for-byte passthrough", mergeDuplicateDateSections(noDup) === noDup, true);
check("plain text passthrough", mergeDuplicateDateSections("Hello there"), "Hello there");

check(
  "three repeats of the same date (with another date in between)",
  mergeDuplicateDateSections(
    `**Dec 27**\n\n* A\n\n**Dec 28**\n\n* X\n\n**Dec 27**\n\n* B\n\n**Dec 27**\n\n* C\n\nEnjoy!`,
  ),
  `**Dec 27**\n\n* A\n* B\n* C\n\n**Dec 28**\n\n* X\n\nEnjoy!`,
);

check(
  "different spellings of the same date merge",
  mergeDuplicateDateSections(
    `### December 27, 2026\n- A\n\n**Dec 27, 2026:**\n- B\n\n__Sunday, Dec. 27th, 2026__\n- C\n\nDay 3 – 27 December 2026\n- D`,
  ),
  `### December 27, 2026\n- A\n- B\n- C\n- D`,
);

check("key: **Dec 27, 2026**", dateHeadingKey("**Dec 27, 2026**"), "12-27-2026");
check("key: ### December 27", dateHeadingKey("### December 27"), "12-27-");
check("key: **Saturday, Dec 27**", dateHeadingKey("**Saturday, Dec 27**"), "12-27-");
check("key: Dec 27:", dateHeadingKey("Dec 27:"), "12-27-");
check("key: **Day 2 – Dec 27**", dateHeadingKey("**Day 2 – Dec 27**"), "12-27-");
check("key: Day 2 (Dec 27, 2026)", dateHeadingKey("Day 2 (Dec 27, 2026)"), "12-27-2026");
check("key: 2026-12-27", dateHeadingKey("2026-12-27"), "12-27-2026");
check(
  "key: prose mentioning a date is not a heading",
  dateHeadingKey("Please note that I've added the massage for December 27th"),
  null,
);
check("key: list item with date is not a heading", dateHeadingKey("* Dec 27"), null);
check("key: Day 2 without date is not a heading", dateHeadingKey("**Day 2**"), null);
check("key: invalid day", dateHeadingKey("Dec 45"), null);

const prose = `**Dec 27, 2026**\n\n* A\n\nI moved the massage to Dec 27, 2026 as requested.\n\n**Dec 28, 2026**\n\n* B\n`;
check("prose mentioning a date does not trigger a merge", mergeDuplicateDateSections(prose) === prose, true);

check(
  "interstitial paragraph between sections stays in place",
  mergeDuplicateDateSections(
    `**Dec 27**\n\n* A\n\nNote: bring cash.\n\n**Dec 28**\n\n* X\n\n**Dec 27**\n\n* B\n\nLet me know!`,
  ),
  `**Dec 27**\n\n* A\n* B\n\nNote: bring cash.\n\n**Dec 28**\n\n* X\n\nLet me know!`,
);

check(
  "sections without lists merge first paragraphs",
  mergeDuplicateDateSections(`**Dec 27**\n\nShopping.\n\n**Dec 27**\n\nMassage.\n\nThanks!`),
  `**Dec 27**\n\nShopping.\n\nMassage.\n\nThanks!`,
);

check(
  "headings inside code fences are ignored",
  mergeDuplicateDateSections("```\nDec 27\nDec 27\n```"),
  "```\nDec 27\nDec 27\n```",
);

check("CRLF line endings preserved", mergeDuplicateDateSections("Dec 27\r\n* A\r\nDec 27\r\n* B\r\n"), "Dec 27\r\n* A\r\n* B\r\n");

check("empty input", mergeDuplicateDateSections(""), "");
check("partial: heading only", mergeDuplicateDateSections("**Dec 27"), "**Dec 27");
check(
  "partial: streaming duplicate heading with no body yet",
  mergeDuplicateDateSections("**Dec 27**\n\n* A\n\n**Dec 27**\n\n"),
  "**Dec 27**\n\n* A\n",
);
check(
  "partial: duplicate heading mid-item",
  mergeDuplicateDateSections("**Dec 27**\n\n* A\n\n**Dec 27**\n\n* Rel"),
  "**Dec 27**\n\n* A\n* Rel",
);
let threw = false;
try {
  for (let i = 0; i <= example.length; i++) mergeDuplicateDateSections(example.slice(0, i));
} catch {
  threw = true;
}
check("every streaming prefix of the example is safe", threw, false);

console.log(failures ? `\n${failures} failure(s)` : "\nAll tests passed");
if (failures) throw new Error(`${failures} test(s) failed`);
