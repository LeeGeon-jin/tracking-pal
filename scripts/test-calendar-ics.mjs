/**
 * Verify .ics generator: CRLF, ≤75-octet UTF-8 folding, escaping,
 * overnight time_blocks, all-day DTEND exclusivity, weather, deterministic UIDs.
 *
 *   node --import tsx scripts/test-calendar-ics.mjs
 *   # or after: npx tsx scripts/test-calendar-ics.mjs
 */
import { createRequire } from "module";
import { pathToFileURL } from "url";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

async function loadIcs() {
  // Prefer tsx register if available
  try {
    const mod = await import(
      pathToFileURL(path.join(root, "src/lib/calendar/ics.ts")).href
    );
    return mod;
  } catch (err) {
    // Fallback: register tsx via createRequire
    const require = createRequire(import.meta.url);
    try {
      require("tsx/cjs");
    } catch {
      /* ignore */
    }
    const mod = await import(
      pathToFileURL(path.join(root, "src/lib/calendar/ics.ts")).href
    );
    return mod;
  }
}

const failures = [];
function assert(cond, msg) {
  if (!cond) failures.push(msg);
  console.log(cond ? `PASS  ${msg}` : `FAIL  ${msg}`);
}

const ics = await loadIcs();
const {
  escapeText,
  foldLine,
  formatIcsLines,
  nextDateValue,
  buildCalendarFeed,
  zonedLocalToUtc,
  formatUtcStamp,
  weatherEventSummary,
} = ics;

// --- escaping ---
assert(escapeText("a\\b;c,d\ne") === "a\\\\b\\;c\\,d\\ne", "escape \\ ; , newline");

// --- folding (UTF-8 safe, ≤75 octets) ---
const longAscii = "SUMMARY:" + "A".repeat(100);
const foldedAscii = foldLine(longAscii);
const asciiLines = foldedAscii.split("\r\n");
assert(asciiLines.length > 1, "long ASCII line folds into multiple lines");
assert(
  asciiLines.every((l) => Buffer.byteLength(l, "utf8") <= 75),
  "each folded ASCII line ≤ 75 octets",
);
assert(asciiLines.slice(1).every((l) => l.startsWith(" ")), "continuations start with space");

const emojiHeavy = "SUMMARY:" + "🤧".repeat(40) + " Allergy";
const foldedEmoji = foldLine(emojiHeavy);
const emojiLines = foldedEmoji.split("\r\n");
assert(
  emojiLines.every((l) => Buffer.byteLength(l, "utf8") <= 75),
  "UTF-8 emoji folding ≤ 75 octets",
);
// Reassemble should equal original (strip leading spaces on continuations)
const reassembled = emojiLines.map((l, i) => (i === 0 ? l : l.slice(1))).join("");
assert(reassembled === emojiHeavy, "folded emoji line reassembles to original");

// --- CRLF in full document ---
const now = new Date("2024-06-15T12:00:00.000Z");
const feed = buildCalendarFeed({
  accountId: "acc-1",
  timezone: "Australia/Sydney",
  locale: "en",
  now,
  items: [
    {
      id: "item-allergy",
      name: "Allergy",
      icon: "🤧",
      fieldType: "rating",
      fieldSchema: { max: 5 },
    },
    {
      id: "item-sleep",
      name: "Sleep",
      icon: "😴",
      fieldType: "time_blocks",
      fieldSchema: {},
    },
    {
      id: "item-med",
      name: "Meds",
      icon: "💊",
      fieldType: "boolean_check",
      fieldSchema: {},
    },
  ],
  entries: [
    {
      id: "e-rating",
      itemId: "item-allergy",
      entryDate: "2024-06-10",
      valueJson: { score: 4, max: 5 },
      note: "Pollen; windy, rainy",
      createdAt: "2024-06-10T01:00:00.000Z",
      updatedAt: "2024-06-10T02:00:00.000Z",
    },
    {
      id: "e-sleep",
      itemId: "item-sleep",
      entryDate: "2024-06-11",
      valueJson: {
        blocks: [
          { start: "23:00", end: "02:30" }, // overnight
          { start: "14:00", end: "15:00" },
        ],
        totalMinutes: 270,
      },
      note: null,
      createdAt: "2024-06-11T01:00:00.000Z",
      updatedAt: "2024-06-11T02:00:00.000Z",
    },
    {
      id: "e-med",
      itemId: "item-med",
      entryDate: "2024-06-12",
      valueJson: { checked: true, time: "08:00" },
      note: null,
      createdAt: "2024-06-12T01:00:00.000Z",
      updatedAt: "2024-06-12T02:00:00.000Z",
    },
    {
      id: "e-med-allday",
      itemId: "item-med",
      entryDate: "2024-06-13",
      valueJson: { checked: true, time: "" },
      note: null,
      createdAt: "2024-06-13T01:00:00.000Z",
      updatedAt: "2024-06-13T02:00:00.000Z",
    },
  ],
  weather: [
    {
      weatherDate: "2024-06-10",
      city: "Parramatta, NSW",
      weatherCode: 61,
      tempMin: 16,
      tempMax: 24,
      humidityAvg: 73,
      fetchedAt: "2024-06-10T06:00:00.000Z",
    },
  ],
  includeWeather: true,
});

assert(feed.includes("\r\n"), "feed uses CRLF");
assert(!/(?<!\r)\n/.test(feed.replace(/\r\n/g, "")), "no bare LF remain after stripping CRLF");
assert(feed.startsWith("BEGIN:VCALENDAR\r\n"), "starts with BEGIN:VCALENDAR");
assert(feed.includes("VERSION:2.0\r\n"), "VERSION:2.0");
assert(feed.includes("PRODID:-//Tracking Pal//Calendar Feed//EN\r\n"), "PRODID");
assert(feed.includes("CALSCALE:GREGORIAN\r\n"), "CALSCALE");
assert(feed.includes("METHOD:PUBLISH\r\n"), "METHOD:PUBLISH");
assert(feed.includes("X-WR-CALNAME:Tracking Pal\r\n"), "X-WR-CALNAME");
assert(feed.includes("X-WR-TIMEZONE:Australia/Sydney\r\n"), "X-WR-TIMEZONE");
assert(feed.includes("REFRESH-INTERVAL;VALUE=DURATION:PT1H\r\n"), "REFRESH-INTERVAL");
assert(feed.includes("X-PUBLISHED-TTL:PT1H\r\n"), "X-PUBLISHED-TTL");

// Physical line octet check
for (const line of feed.split("\r\n").filter(Boolean)) {
  if (Buffer.byteLength(line, "utf8") > 75) {
    failures.push(`line exceeds 75 octets: ${line.slice(0, 40)}… (${Buffer.byteLength(line, "utf8")})`);
  }
}
assert(
  feed.split("\r\n").filter(Boolean).every((l) => Buffer.byteLength(l, "utf8") <= 75),
  "all physical lines ≤ 75 octets",
);

// Special char escaping in DESCRIPTION
assert(feed.includes("Pollen\\; windy\\, rainy"), "DESCRIPTION escapes ; and ,");

// All-day DTEND exclusivity
assert(nextDateValue("2024-06-10") === "20240611", "nextDateValue exclusive end");
assert(feed.includes("DTSTART;VALUE=DATE:20240610"), "rating all-day DTSTART");
assert(feed.includes("DTEND;VALUE=DATE:20240611"), "rating all-day exclusive DTEND");
assert(feed.includes("UID:entry-e-rating@tracking-pal"), "deterministic entry UID");

// Overnight time_blocks → two UIDs, timed Z stamps
assert(feed.includes("UID:block-e-sleep-0@tracking-pal"), "overnight block UID idx 0");
assert(feed.includes("UID:block-e-sleep-1@tracking-pal"), "day block UID idx 1");

const overnightStart = zonedLocalToUtc("2024-06-11", "23:00", "Australia/Sydney");
const overnightEnd = zonedLocalToUtc("2024-06-12", "02:30", "Australia/Sydney");
assert(overnightStart instanceof Date && overnightEnd instanceof Date, "overnight zoned conversion");
assert(overnightEnd.getTime() > overnightStart.getTime(), "overnight end after start");
assert(
  feed.includes(`DTSTART:${formatUtcStamp(overnightStart)}`),
  "overnight DTSTART is UTC Z",
);
assert(feed.includes(`DTEND:${formatUtcStamp(overnightEnd)}`), "overnight DTEND is UTC Z");

// boolean_check timed 15 min
const medStart = zonedLocalToUtc("2024-06-12", "08:00", "Australia/Sydney");
const medEnd = new Date(medStart.getTime() + 15 * 60 * 1000);
assert(feed.includes(`DTSTART:${formatUtcStamp(medStart)}`), "boolean_check timed start");
assert(feed.includes(`DTEND:${formatUtcStamp(medEnd)}`), "boolean_check 15-min end");
assert(feed.includes("UID:entry-e-med@tracking-pal"), "boolean_check UID");

// boolean_check without time → all-day
assert(feed.includes("UID:entry-e-med-allday@tracking-pal"), "boolean_check all-day UID");
assert(feed.includes("DTSTART;VALUE=DATE:20240613"), "boolean_check all-day DTSTART");
assert(feed.includes("DTEND;VALUE=DATE:20240614"), "boolean_check all-day DTEND");

// Weather
const wSummary = weatherEventSummary({
  weatherDate: "2024-06-10",
  city: "Parramatta, NSW",
  weatherCode: 61,
  tempMin: 16,
  tempMax: 24,
  humidityAvg: 73,
});
assert(wSummary.includes("16~24°C"), "weather summary temp");
assert(wSummary.includes("73%"), "weather summary humidity");
assert(wSummary.includes("Parramatta, NSW"), "weather summary city");
assert(feed.includes("UID:weather-acc-1-2024-06-10@tracking-pal"), "weather UID");
assert(feed.includes("DTSTART;VALUE=DATE:20240610"), "weather all-day");

// weather=omit
const noWeather = buildCalendarFeed({
  accountId: "acc-1",
  timezone: "UTC",
  locale: "en",
  now,
  items: [],
  entries: [],
  weather: [
    {
      weatherDate: "2024-06-10",
      city: "X",
      weatherCode: 0,
      tempMin: 1,
      tempMax: 2,
      humidityAvg: 3,
    },
  ],
  includeWeather: false,
});
assert(!noWeather.includes("UID:weather-"), "weather omitted when includeWeather=false");

// formatIcsLines ends with CRLF
const tiny = formatIcsLines(["BEGIN:VCALENDAR", "END:VCALENDAR"]);
assert(tiny.endsWith("\r\n"), "document ends with CRLF");

console.log("\n=== calendar ICS tests ===");
if (failures.length) {
  console.error(`${failures.length} failure(s):`);
  for (const f of failures) console.error(" -", f);
  process.exit(1);
}
console.log("✓ All ICS generator checks passed.");
