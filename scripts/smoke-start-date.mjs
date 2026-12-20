/**
 * Mobile smoke: default starters, no medication, custom startDate filtering.
 *   npm run build && npm run start
 *   node scripts/smoke-start-date.mjs [baseUrl]
 */
import { chromium, devices } from "playwright";
import fs from "fs";
import path from "path";

const BASE = process.argv[2] || "http://127.0.0.1:3000";
const OUT = "/opt/cursor/artifacts";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  ...devices["iPhone 13"],
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  permissions: [],
  locale: "en-US",
});
const page = await context.newPage();
await page.addInitScript(() => {
  if (sessionStorage.getItem("__tp_cleared")) return;
  try {
    indexedDB.deleteDatabase("tracking-pal");
    localStorage.clear();
  } catch {
    /* ignore */
  }
  sessionStorage.setItem("__tp_cleared", "1");
});

const failures = [];
function assert(cond, msg) {
  if (!cond) failures.push(msg);
  console.log(cond ? `PASS  ${msg}` : `FAIL  ${msg}`);
}

async function shot(name) {
  await page.screenshot({ path: path.join(OUT, name), fullPage: false });
}

async function dismissCity() {
  const later = page.getByRole("button", { name: /later|Maybe later/i });
  if (await later.count()) {
    await later.first().click();
    await page.waitForTimeout(400);
  }
}

function localYmd(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function shiftYmd(ymd, delta) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return localYmd(dt);
}

await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForSelector("header.cal-header", { timeout: 30000 });
await dismissCity();
await page.waitForTimeout(800);
await shot("sd-01-home-starters.png");

const homeState = await page.evaluate(() => {
  const chips = Array.from(document.querySelectorAll("button.allday-chip")).map((el) =>
    (el.textContent || "").trim(),
  );
  const timelineText = document.querySelector(".timeline")?.textContent || "";
  const allText = document.body.innerText || "";
  return {
    chips,
    hasAllergy: chips.some((c) => /allergy/i.test(c)),
    hasSleep: /sleep/i.test(allText),
    hasMental: chips.some((c) => /mental/i.test(c)),
    hasExpense: chips.some((c) => /spend|expense/i.test(c)),
    hasMed: /💊|medication|meds|用药|用藥|药丸|藥丸/i.test(allText + timelineText),
  };
});
console.log("HOME", homeState);
assert(homeState.hasAllergy, "Allergy starter visible by default today");
assert(homeState.hasMental || homeState.hasExpense, "other starters visible by default");
assert(!homeState.hasMed, "medication/pill starter completely gone");

// Create custom item with default startDate (today)
await page.locator("header.cal-header button.icon-btn").last().tap();
await page.waitForTimeout(500);
const newItemTab = page.getByRole("tab", { name: /new item/i });
assert(await newItemTab.count(), "New item tab available when starters enabled");
await newItemTab.tap();
await page.waitForTimeout(300);

const startDateValue = await page.evaluate(() => {
  const input = document.querySelector('.modal-backdrop input[type="date"]');
  return input?.value || null;
});
const today = localYmd();
console.log("START DATE DEFAULT", startDateValue, "today", today);
assert(startDateValue === today, "custom item Start date defaults to today");

await page.locator(".modal-backdrop input.field").first().fill("Water Check");
await page.getByRole("button", { name: /^save$/i }).last().tap();
await page.waitForTimeout(700);
await shot("sd-02-created-custom.png");

const closeBtn = page.getByRole("button", { name: /close/i });
if (await closeBtn.count()) {
  await closeBtn.first().tap();
  await page.waitForTimeout(400);
}

const todayChips = await page.evaluate(() =>
  Array.from(document.querySelectorAll("button.allday-chip")).map((el) =>
    (el.textContent || "").trim(),
  ),
);
assert(
  todayChips.some((c) => /water check/i.test(c)),
  "custom item visible on today",
);

// Go to yesterday via week strip (.week-day buttons). If today is Monday,
// yesterday is outside the current Mon–Sun strip — swipe to previous week first.
const yesterday = shiftYmd(today, -1);
const ydayDayNum = String(Number(yesterday.slice(-2)));
const todayDow = new Date().getDay(); // 0=Sun … 1=Mon
if (todayDow === 1) {
  const strip = page.locator(".week-strip");
  const box = await strip.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
  }
}
const navOk = await page.evaluate((dayNum) => {
  const days = Array.from(document.querySelectorAll(".week-strip button.week-day"));
  const match = days.find((b) => {
    const dateEl = b.querySelector(".week-date");
    return (dateEl?.textContent || "").trim() === dayNum;
  });
  if (match) {
    match.click();
    return true;
  }
  return false;
}, ydayDayNum);
console.log("NAV YDAY", navOk, yesterday, "day", ydayDayNum);
assert(navOk, "can navigate week strip to yesterday");
await page.waitForTimeout(700);
await shot("sd-03-yesterday.png");

const ydayState = await page.evaluate(() => {
  const chips = Array.from(document.querySelectorAll("button.allday-chip")).map((el) =>
    (el.textContent || "").trim(),
  );
  return {
    chips,
    hasWater: chips.some((c) => /water check/i.test(c)),
    hasAllergy: chips.some((c) => /allergy/i.test(c)),
    hasMed: chips.some((c) => /💊|med/i.test(c)),
  };
});
console.log("YDAY", ydayState);
assert(!ydayState.hasWater, "custom item with startDate=today hidden on yesterday");
assert(ydayState.hasAllergy, "starter Allergy still visible on yesterday (no startDate)");
assert(!ydayState.hasMed, "no medication on yesterday either");

// /items: starters Enabled, no med template
await page.goto(BASE + "/items", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(600);
await dismissCity();
await shot("sd-04-items.png");

const itemsState = await page.evaluate(() => {
  const text = document.body.innerText || "";
  const cards = Array.from(document.querySelectorAll(".list-card")).map((c) =>
    (c.textContent || "").trim(),
  );
  return {
    hasWater: cards.some((c) => /water check/i.test(c)),
    hasAllergyEnabled: cards.some(
      (c) => /allergy/i.test(c) && /enabled/i.test(c),
    ),
    hasMed: /💊|timed check-in|medication|meds|用药|用藥/i.test(text),
  };
});
console.log("ITEMS", itemsState);
assert(itemsState.hasWater, "/items lists custom Water Check");
assert(itemsState.hasAllergyEnabled, "/items Allergy starter shows Enabled");
assert(!itemsState.hasMed, "/items has no medication starter");

await browser.close();

if (failures.length) {
  console.error("\nFAILED CHECKS:\n" + failures.map((f) => `- ${f}`).join("\n"));
  process.exit(1);
}
console.log("\nAll start-date smoke checks passed.");
