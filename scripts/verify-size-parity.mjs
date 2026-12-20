/**
 * Assert computed sizes at 390×844 / 16px root match backup/before-large-font-fix values.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", ".tmp", "size-parity");
mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";

/** Expected computed px from backup/before-large-font-fix-2026-12-20 at 16px root. */
const EXPECTED = {
  "html.fontSize": "16px",
  ".pill-btn.fontSize": "15px",
  ".pill-btn.paddingTop": "8px",
  ".pill-btn.paddingLeft": "14px",
  ".icon-btn.width": "44px",
  ".icon-btn.height": "44px",
  ".icon-btn.minWidth": "44px",
  ".icon-btn svg.width": "24px",
  ".icon-btn svg.height": "24px",
  ".pill-group.gap": "2px",
  ".pill-group.paddingTop": "2px",
  ".cal-header.paddingLeft": "14px",
  ".cal-header.gap": "10px",
  ".week-weekday.fontSize": "11px",
  ".week-date.width": "34px",
  ".week-date.height": "34px",
  ".week-date.fontSize": "17px",
  ".selected-title.fontSize": "20px",
  ".selected-sub.fontSize": "13px",
  ".allday-chip.paddingTop": "8px",
  ".allday-chip.paddingLeft": "10px",
  ".timeline-label.fontSize": "11px",
  ".floating-nav.left": "14px",
  ".floating-nav.right": "14px",
  ".segmented > button.fontSize": "14px",
  ".segmented > button.paddingLeft": "12px",
  ".field.fontSize": "15px",
  ".label.fontSize": "12px",
  ".page-title.fontSize": "28px",
  ".page-sub.fontSize": "13px",
  ".section-title.fontSize": "15px",
  ".stat-value.fontSize": "26px",
  ".chip.fontSize": "13px",
  ".toast.fontSize": "13px",
};

async function dismissCity(page) {
  const buttons = page.locator(".modal-backdrop .sheet button");
  for (let i = 0; i < (await buttons.count()); i++) {
    const text = ((await buttons.nth(i).textContent()) || "").trim();
    if (/later|稍后再说|skip/i.test(text)) {
      await buttons.nth(i).click();
      await page.waitForTimeout(300);
      return;
    }
  }
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  colorScheme: "dark",
  locale: "en-US",
});
const page = await context.newPage();
await page.addInitScript(() => {
  localStorage.setItem("tracking_pal_allday_layout", "scroll_clean");
});
await page.goto(BASE, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(900);
await dismissCity(page);
await page.evaluate(() => {
  document.documentElement.classList.add("dark");
  document.documentElement.dataset.theme = "dark";
  // Force exact 16px root (parity baseline).
  document.documentElement.style.fontSize = "16px";
});
await page.waitForSelector(".cal-header");
await page.waitForTimeout(400);

const measured = await page.evaluate(() => {
  const pick = (sel, prop) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    return getComputedStyle(el)[prop];
  };
  const month = document.querySelector(".cal-header > .pill-btn");
  const group = document.querySelector(".cal-header > .pill-group");
  const icon = group?.querySelector(".icon-btn");
  const svg = icon?.querySelector("svg");
  const floatNav = document.querySelector(".floating-nav");
  const today = document.querySelector(".floating-nav > .pill-btn");
  const floatIcon = document.querySelector(".floating-nav .icon-btn");
  const floatSvg = floatIcon?.querySelector("svg");
  const chip = document.querySelector(".allday-chip");

  const cs = (el) => (el ? getComputedStyle(el) : null);
  const m = cs(month);
  const i = cs(icon);
  const s = cs(svg);
  const fi = cs(floatIcon);
  const fs = cs(floatSvg);
  const t = cs(today);
  const c = cs(chip);
  const fn = cs(floatNav);

  return {
    "html.fontSize": getComputedStyle(document.documentElement).fontSize,
    ".pill-btn.fontSize": m?.fontSize,
    ".pill-btn.paddingTop": m?.paddingTop,
    ".pill-btn.paddingLeft": m?.paddingLeft,
    ".icon-btn.width": i?.width,
    ".icon-btn.height": i?.height,
    ".icon-btn.minWidth": i?.minWidth,
    ".icon-btn svg.width": s?.width,
    ".icon-btn svg.height": s?.height,
    ".pill-group.gap": cs(group)?.gap || cs(group)?.columnGap,
    ".pill-group.paddingTop": cs(group)?.paddingTop,
    ".cal-header.paddingLeft": pick(".cal-header", "paddingLeft"),
    ".cal-header.gap": pick(".cal-header", "gap") || pick(".cal-header", "columnGap"),
    ".week-weekday.fontSize": pick(".week-weekday", "fontSize"),
    ".week-date.width": pick(".week-date", "width"),
    ".week-date.height": pick(".week-date", "height"),
    ".week-date.fontSize": pick(".week-date", "fontSize"),
    ".selected-title.fontSize": pick(".selected-title", "fontSize"),
    ".selected-sub.fontSize": pick(".selected-sub", "fontSize"),
    ".allday-chip.paddingTop": c?.paddingTop,
    ".allday-chip.paddingLeft": c?.paddingLeft,
    ".allday-chip.fontSize": c?.fontSize,
    ".allday-chip.height": c ? `${c.height}` : null,
    ".timeline-label.fontSize": pick(".timeline-label", "fontSize"),
    ".floating-nav.left": fn?.left,
    ".floating-nav.right": fn?.right,
    ".floating-today.fontSize": t?.fontSize,
    ".floating-today.paddingLeft": t?.paddingLeft,
    ".floating-icon.width": fi?.width,
    ".floating-icon.svg.width": fs?.width,
    monthWidth: month?.getBoundingClientRect().width,
    monthCompact: (month?.getBoundingClientRect().width || 999) < 390 * 0.45,
    stripHeight: document.querySelector(".allday-strip")?.getBoundingClientRect().height,
    chipHeight: chip?.getBoundingClientRect().height,
    chipsReadable: (chip?.getBoundingClientRect().height || 0) >= 36,
  };
});

// Open quick entry for segmented/field/label
await page.locator(".cal-header .icon-btn").last().click();
await page.waitForSelector(".sheet");
await page.waitForTimeout(300);
const sheetMeasured = await page.evaluate(() => {
  const pick = (sel, prop) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    return getComputedStyle(el)[prop];
  };
  return {
    ".segmented > button.fontSize": pick(".segmented > button", "fontSize"),
    ".segmented > button.paddingLeft": pick(".segmented > button", "paddingLeft"),
    ".field.fontSize": pick(".sheet .field", "fontSize"),
    ".label.fontSize": pick(".sheet .label", "fontSize"),
    ".sheet.paddingLeft": pick(".sheet", "paddingLeft"),
  };
});
Object.assign(measured, sheetMeasured);

await page.screenshot({ path: join(OUT, "home-parity-390.png"), fullPage: false });
// close sheet by clicking close
await page.locator('.sheet button:has-text("Close"), .sheet button:has-text("关闭")').first().click().catch(() => {});
await page.waitForTimeout(200);
await page.screenshot({ path: join(OUT, "home-after-close-390.png"), fullPage: false });

// Visit settings for page-title
await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await dismissCity(page);
await page.evaluate(() => {
  document.documentElement.style.fontSize = "16px";
});
const settingsMeasured = await page.evaluate(() => {
  const pick = (sel, prop) => {
    const el = document.querySelector(sel);
    return el ? getComputedStyle(el)[prop] : null;
  };
  return {
    ".page-title.fontSize": pick(".page-title", "fontSize"),
    ".page-sub.fontSize": pick(".page-sub", "fontSize"),
    ".section-title.fontSize": pick(".section-title", "fontSize"),
    ".chip.fontSize": pick(".chip", "fontSize"),
  };
});
Object.assign(measured, settingsMeasured);
await page.screenshot({ path: join(OUT, "settings-parity-390.png"), fullPage: false });

await context.close();
await browser.close();

const diffs = [];
for (const [key, expected] of Object.entries(EXPECTED)) {
  const actual = measured[key];
  if (actual == null) {
    diffs.push({ key, expected, actual: null, status: "MISSING" });
  } else if (String(actual) !== String(expected)) {
    diffs.push({ key, expected, actual, status: "DIFF" });
  } else {
    diffs.push({ key, expected, actual, status: "OK" });
  }
}

console.log(JSON.stringify({ measured, diffs }, null, 2));
const bad = diffs.filter((d) => d.status !== "OK");
console.log("\n=== parity summary ===");
console.log(`OK: ${diffs.filter((d) => d.status === "OK").length}`);
console.log(`DIFF/MISSING: ${bad.length}`);
for (const d of bad) console.log(`  ${d.status} ${d.key}: expected=${d.expected} actual=${d.actual}`);
console.log(`artifacts: ${OUT}`);
if (bad.length || !measured.monthCompact || !measured.chipsReadable) process.exitCode = 1;
