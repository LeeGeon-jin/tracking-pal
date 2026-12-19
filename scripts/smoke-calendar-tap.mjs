/**
 * Mobile smoke: starter hide-when-enabled + calendar card → Quick Entry.
 *   npm run build && npm run start
 *   node scripts/smoke-calendar-tap.mjs [baseUrl]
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
// Clear storage once before first load (initScript would wipe on every navigation).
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

async function openPlus() {
  await page.locator("header.cal-header button.icon-btn").last().tap();
  await page.waitForTimeout(500);
}

await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForSelector("header.cal-header", { timeout: 30000 });
await dismissCity();
await shot("tap-01-home.png");

// Open + → New item → Enable Allergy
await openPlus();
const sheet0 = page.locator(".modal-backdrop .sheet");
await sheet0.waitFor({ state: "visible", timeout: 10000 });

// May already be on New item if no active items
const newItemTab = page.getByRole("tab", { name: /new item/i });
if (await newItemTab.count()) {
  await newItemTab.tap();
  await page.waitForTimeout(300);
}

const allergyBefore = await page.evaluate(() => {
  const modal = document.querySelector(".modal-backdrop .sheet");
  const rows = Array.from(modal?.querySelectorAll("li button, .pill-row") || []);
  const allergy = rows.find((el) => /allergy/i.test(el.textContent || ""));
  return {
    found: !!allergy,
    text: allergy?.textContent?.trim() || null,
    enable: /enable/i.test(allergy?.textContent || ""),
  };
});
console.log("ALLERGY BEFORE", allergyBefore);
assert(allergyBefore.found && allergyBefore.enable, "Allergy starter shows Enable before enabling");

await page
  .locator(".modal-backdrop .sheet li button, .modal-backdrop .sheet .pill-row")
  .filter({ hasText: /allergy/i })
  .first()
  .tap();
await page.waitForTimeout(800);
await shot("tap-02-allergy-enabled.png");

// Close sheet if still open (enable switches to entry mode)
const closeBtn = page.getByRole("button", { name: /close/i });
if (await closeBtn.count()) {
  await closeBtn.first().tap();
  await page.waitForTimeout(400);
}

// Re-open + → New item → Allergy must be hidden
await openPlus();
const newItemTab2 = page.getByRole("tab", { name: /new item/i });
assert(await newItemTab2.count(), "New item tab available after enabling Allergy");
await newItemTab2.tap();
await page.waitForTimeout(400);
await shot("tap-03-new-item-no-allergy.png");

const allergyAfter = await page.evaluate(() => {
  const modal = document.querySelector(".modal-backdrop .sheet");
  const text = modal?.textContent || "";
  const rows = Array.from(modal?.querySelectorAll("li button, .pill-row") || []);
  const allergyEnable = rows.some(
    (el) => /allergy/i.test(el.textContent || "") && /enable/i.test(el.textContent || ""),
  );
  return { allergyEnable, textSnippet: text.slice(0, 200) };
});
console.log("ALLERGY AFTER", allergyAfter);
assert(!allergyAfter.allergyEnable, "Allergy no longer listed as Enable in + New item");

await page.getByRole("button", { name: /close/i }).first().tap();
await page.waitForTimeout(400);

// Tap Allergy — No entry card in all-day strip
const allergyChip = page.locator("button.allday-chip").filter({ hasText: /allergy/i });
await allergyChip.first().waitFor({ state: "visible", timeout: 10000 });
const chipText = await allergyChip.first().innerText();
console.log("CHIP", chipText);
assert(/no entry/i.test(chipText), "Allergy all-day chip shows No entry");

await allergyChip.first().tap();
await page.waitForTimeout(600);
await shot("tap-04-quick-entry-allergy.png");

const entrySheet = await page.evaluate(() => {
  const modal = document.querySelector(".modal-backdrop .sheet");
  const select = modal?.querySelector("select");
  const selectedText = select?.selectedOptions?.[0]?.textContent || "";
  return {
    open: !!modal,
    selectedText,
    hasSave: /save entry/i.test(modal?.textContent || ""),
    hasScore: /score/i.test(modal?.textContent || ""),
  };
});
console.log("ENTRY SHEET", entrySheet);
assert(entrySheet.open, "Quick Entry opens from Allergy chip tap");
assert(/allergy/i.test(entrySheet.selectedText), "Quick Entry pre-selected to Allergy");
assert(entrySheet.hasSave && entrySheet.hasScore, "Allergy rating form ready to record");

// Save a score
const range = page.locator(".modal-backdrop input[type=range]").first();
if (await range.count()) {
  await range.fill("4");
}
await page.getByRole("button", { name: /save entry/i }).tap();
await page.waitForTimeout(700);
await shot("tap-05-after-save.png");

const chipAfter = await page.locator("button.allday-chip").filter({ hasText: /allergy/i }).first().innerText();
console.log("CHIP AFTER", chipAfter);
assert(/4\/5/.test(chipAfter), "Allergy chip updates to recorded score 4/5");

// /items page shows Enabled for Allergy
await page.goto(BASE + "/items", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(600);
await dismissCity();
await shot("tap-06-items-enabled.png");

const itemsEnabled = await page.evaluate(() => {
  const cards = Array.from(document.querySelectorAll(".list-card"));
  const myAllergy = cards.find(
    (c) => /allergy/i.test(c.textContent || "") && /edit|archive/i.test(c.textContent || ""),
  );
  const tplAllergy = cards.find(
    (c) =>
      /allergy/i.test(c.textContent || "") &&
      (/enable/i.test(c.textContent || "") || /enabled/i.test(c.textContent || "")),
  );
  const btn = tplAllergy?.querySelector("button");
  return {
    myItemFound: !!myAllergy,
    tplFound: !!tplAllergy,
    btnText: btn?.textContent?.trim() || null,
    disabled: btn?.disabled ?? null,
    className: btn?.className || null,
  };
});
console.log("ITEMS ENABLED", itemsEnabled);
assert(itemsEnabled.myItemFound, "/items My items lists Allergy");
assert(
  itemsEnabled.tplFound && /enabled/i.test(itemsEnabled.btnText || "") && itemsEnabled.disabled,
  "/items starter Allergy shows Enabled (disabled)",
);

await browser.close();

if (failures.length) {
  console.error("\nFAILED CHECKS:\n" + failures.map((f) => `- ${f}`).join("\n"));
  process.exit(1);
}
console.log("\nAll calendar-tap smoke checks passed.");
