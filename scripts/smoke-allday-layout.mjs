/**
 * Mobile smoke: AllDayStrip layout A/B/C preference + settings previews.
 *   npm run build && npm run start
 *   node scripts/smoke-allday-layout.mjs [baseUrl]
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
});
const page = await context.newPage();

const failures = [];
function assert(cond, msg) {
  if (!cond) failures.push(msg);
  console.log(cond ? `PASS  ${msg}` : `FAIL  ${msg}`);
}

async function shot(name) {
  await page.screenshot({ path: path.join(OUT, name), fullPage: false });
}

async function dismissCity() {
  for (let i = 0; i < 5; i++) {
    const backdrop = page.locator(".modal-backdrop");
    const later = page.getByRole("button", { name: /later|稍后|稍後|Maybe later/i });
    if (await later.count()) {
      await later.first().click({ force: true }).catch(() => {});
      await page.waitForTimeout(300);
    } else if (await backdrop.count()) {
      await page.keyboard.press("Escape").catch(() => {});
      await backdrop.first().click({ force: true, position: { x: 8, y: 8 } }).catch(() => {});
      await page.waitForTimeout(300);
    } else {
      break;
    }
  }
  // Ensure backdrop is gone before interacting with settings controls
  await page.locator(".modal-backdrop").waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
}

// Clear origin storage once, then reload into a clean default state
await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.evaluate(() => {
  try {
    indexedDB.deleteDatabase("tracking-pal");
    localStorage.clear();
  } catch {
    /* ignore */
  }
});
await page.reload({ waitUntil: "networkidle", timeout: 60000 });

async function stripState() {
  return page.evaluate(() => {
    const el = document.querySelector(".allday-strip");
    if (!el) return null;
    const cs = getComputedStyle(el);
    const webkitHidden = (() => {
      try {
        // webkit scrollbar display via stylesheet rule — approximate via scrollbarWidth
        return cs.scrollbarWidth === "none";
      } catch {
        return false;
      }
    })();
    return {
      className: el.className,
      display: cs.display,
      overflowX: cs.overflowX,
      scrollbarWidth: cs.scrollbarWidth,
      gridCols: cs.gridTemplateColumns,
      stored: localStorage.getItem("tracking_pal_allday_layout"),
      webkitHidden,
    };
  });
}

await page.waitForSelector("header.cal-header", { timeout: 30000 });
await dismissCity();

let state = await stripState();
console.log("DEFAULT", state);
assert(!!state, "allday strip present on home");
assert(
  state?.className.includes("allday-strip--scroll-clean"),
  "default layout class is scroll-clean (C)",
);
assert(state?.stored == null || state?.stored === "scroll_clean", "default localStorage is unset/C");
assert(state?.display === "flex", "default C uses flex row");
await shot("allday-layout-01-default-c-home.png");

// Open settings
await page.goto(BASE + "/settings", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForSelector(".allday-layout-options", { timeout: 15000 });
await dismissCity();
await page.locator(".allday-layout-options").scrollIntoViewIfNeeded();

const previews = await page.evaluate(() => {
  const opts = Array.from(document.querySelectorAll(".allday-layout-option"));
  return opts.map((opt) => {
    const preview = opt.querySelector(".allday-layout-preview");
    const cards = preview ? preview.querySelectorAll(".allday-layout-mini-card").length : 0;
    const scrollbar = !!preview?.querySelector(".allday-layout-preview-scrollbar");
    const wrap = preview?.classList.contains("allday-layout-preview--wrap") ?? false;
    const clipped = preview
      ? preview.querySelectorAll(".allday-layout-mini-card--clipped").length
      : 0;
    return {
      checked: opt.getAttribute("aria-checked") === "true",
      cards,
      scrollbar,
      wrap,
      clipped,
      classes: preview?.className ?? "",
    };
  });
});
console.log("PREVIEWS", JSON.stringify(previews, null, 2));
assert(previews.length === 3, "3 layout option cards");
assert(previews.every((p) => p.cards === 4), "each preview has 4 mini cards");
assert(previews[0].wrap && !previews[0].scrollbar, "A preview is wrap grid");
assert(!previews[1].wrap && previews[1].scrollbar && previews[1].clipped === 1, "B preview has scrollbar + clip");
assert(!previews[2].wrap && !previews[2].scrollbar && previews[2].clipped === 1, "C preview clean clipped, no scrollbar");
assert(previews[2].checked, "C selected by default in settings");
await shot("allday-layout-02-settings-default-c.png");

async function chooseLayout(index, expected) {
  await dismissCity();
  const opt = page.locator('.allday-layout-option[role="radio"]').nth(index);
  await opt.scrollIntoViewIfNeeded();
  await opt.click({ force: true });
  await page.waitForTimeout(250);
  const stored = await page.evaluate(() => localStorage.getItem("tracking_pal_allday_layout"));
  assert(stored === expected, `localStorage set to ${expected} after choosing option ${index}`);
}

// Switch to A
await chooseLayout(0, "wrap");
await shot("allday-layout-03-settings-a.png");

await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
await dismissCity();
await page.waitForSelector(".allday-strip--wrap", { timeout: 15000 });
state = await stripState();
console.log("LAYOUT A", state);
assert(state?.className.includes("allday-strip--wrap"), "home strip uses wrap after A");
assert(state?.display === "grid", "A uses CSS grid");
assert(state?.stored === "wrap", "persisted wrap");
await shot("allday-layout-04-home-a.png");

// Switch to B via settings
await page.goto(BASE + "/settings", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForSelector(".allday-layout-options", { timeout: 15000 });
await chooseLayout(1, "scroll_bar");
await shot("allday-layout-05-settings-b.png");

await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
await dismissCity();
await page.waitForSelector(".allday-strip--scroll-bar", { timeout: 15000 });
state = await stripState();
console.log("LAYOUT B", state);
assert(state?.className.includes("allday-strip--scroll-bar"), "home strip uses scroll-bar after B");
assert(state?.display === "flex", "B uses flex row");
assert(state?.scrollbarWidth === "thin", "B shows thin scrollbar");
await shot("allday-layout-06-home-b.png");

// Switch back to C and reload persistence
await page.goto(BASE + "/settings", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForSelector(".allday-layout-options", { timeout: 15000 });
await chooseLayout(2, "scroll_clean");

await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
await dismissCity();
await page.waitForSelector(".allday-strip--scroll-clean", { timeout: 15000 });
state = await stripState();
assert(state?.className.includes("allday-strip--scroll-clean"), "home strip C after switch");
await page.reload({ waitUntil: "networkidle" });
await dismissCity();
await page.waitForSelector(".allday-strip--scroll-clean", { timeout: 15000 });
state = await stripState();
console.log("AFTER RELOAD C", state);
assert(state?.stored === "scroll_clean", "C persists across reload");
assert(state?.className.includes("allday-strip--scroll-clean"), "C class persists across reload");
await shot("allday-layout-07-home-c-reload.png");

// Theme-aware previews: dark + light (via localStorage + DOM, avoid city modal intercepts)
await page.goto(BASE + "/settings", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForSelector(".allday-layout-options", { timeout: 15000 });
await dismissCity();
await page.evaluate(() => {
  localStorage.setItem("tracking_pal_theme", "dark");
  document.documentElement.dataset.theme = "dark";
  document.documentElement.classList.add("dark");
});
await page.waitForTimeout(200);
await shot("allday-layout-08-settings-dark.png");
const darkOk = await page.evaluate(() => {
  const preview = document.querySelector(".allday-layout-preview");
  if (!preview) return false;
  return (
    document.documentElement.classList.contains("dark") &&
    preview.querySelectorAll(".allday-layout-mini-card").length === 4
  );
});
assert(darkOk, "dark theme settings previews render");

await page.evaluate(() => {
  localStorage.setItem("tracking_pal_theme", "light");
  document.documentElement.dataset.theme = "light";
  document.documentElement.classList.remove("dark");
});
await page.waitForTimeout(200);
await shot("allday-layout-09-settings-light.png");
const lightOk = await page.evaluate(() => {
  const preview = document.querySelector(".allday-layout-preview");
  if (!preview) return false;
  return (
    !document.documentElement.classList.contains("dark") &&
    preview.querySelectorAll(".allday-layout-mini-card").length === 4
  );
});
assert(lightOk, "light theme settings previews render");

await browser.close();

if (failures.length) {
  console.error("\nFAILURES:\n" + failures.map((f) => ` - ${f}`).join("\n"));
  process.exit(1);
}
console.log("\nAll allday layout smoke checks passed.");
