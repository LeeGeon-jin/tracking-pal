/**
 * Visual regression checks for month-pill width + AllDayStrip height.
 * Captures screenshots AND asserts geometry. Screenshots must be inspected.
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", ".tmp", "regression-verify");
mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";
const ALLDAY_LAYOUT_KEY = "tracking_pal_allday_layout";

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
  const backdrop = page.locator(".modal-backdrop").first();
  if (await backdrop.count()) {
    await backdrop.click({ position: { x: 8, y: 8 } }).catch(() => {});
  }
}

async function measureHome(page) {
  return page.evaluate(() => {
    const header = document.querySelector(".cal-header");
    const month = header?.querySelector(".pill-btn");
    const group = header?.querySelector(".pill-group");
    const strip = document.querySelector(".allday-strip");
    const chips = [...(strip?.querySelectorAll(".allday-chip") || [])];
    const timeline = document.querySelector(".timeline");
    const shell = document.querySelector(".phone-shell");

    const mr = month?.getBoundingClientRect();
    const gr = group?.getBoundingClientRect();
    const sr = shell?.getBoundingClientRect();
    const tr = timeline?.getBoundingClientRect();
    const stripR = strip?.getBoundingClientRect();

    // Approximate content width of month pill (text + chevron + padding)
    const label = month?.querySelector(".pill-btn-label");
    const labelW = label?.getBoundingClientRect().width ?? 0;
    const monthW = mr?.width ?? 0;
    const shellW = sr?.width ?? 0;

    const chipHeights = chips.map((c) => c.getBoundingClientRect().height);
    const chipTexts = chips.map((c) => (c.innerText || "").replace(/\s+/g, " ").trim());

    return {
      rootFontSize: getComputedStyle(document.documentElement).fontSize,
      layoutClass: strip?.className || "",
      monthWidth: monthW,
      monthLabelWidth: labelW,
      monthText: (month?.innerText || "").trim(),
      // Pill should hug content: width roughly label + icon + padding (~40px), not half the screen
      monthCompact: monthW > 0 && monthW < shellW * 0.48 && monthW <= labelW + 56,
      monthNotHalfScreen: monthW < shellW * 0.45,
      groupRight: gr?.right ?? null,
      shellRight: sr?.right ?? null,
      plusFullyVisible: !!(gr && sr && gr.right <= sr.right + 0.5),
      stripHeight: stripR?.height ?? 0,
      chipCount: chips.length,
      chipHeights,
      minChipHeight: chipHeights.length ? Math.min(...chipHeights) : 0,
      chipTexts,
      chipsReadable: chipHeights.every((h) => h >= 36) && chipTexts.every((t) => t.length > 2),
      timelineTop: tr?.top ?? null,
      stripBottom: stripR?.bottom ?? null,
      // Timeline should start at or below strip bottom (small gap OK; overlap is bad)
      noTimelineOverlap: !!(tr && stripR && tr.top >= stripR.bottom - 2),
      headerOverflow: header ? header.scrollWidth - header.clientWidth : 0,
      shellOverflow: shell ? shell.scrollWidth - shell.clientWidth : 0,
    };
  });
}

async function openQuickEntry(page) {
  await page.locator(".cal-header .icon-btn").last().click();
  await page.waitForSelector('.sheet[role="dialog"]', { timeout: 8000 });
  const select = page.locator(".sheet select.field").first();
  if (await select.count()) {
    const options = await select.locator("option").allTextContents();
    const sleepIdx = options.findIndex((t) => /sleep|睡眠/i.test(t));
    if (sleepIdx >= 0) {
      const value = await select.locator("option").nth(sleepIdx).getAttribute("value");
      if (value) await select.selectOption(value);
    }
  }
  await page.waitForTimeout(300);
  return page.evaluate(() => {
    const sheet = document.querySelector(".sheet");
    const row = document.querySelector(".time-block-row");
    const inputs = row ? [...row.querySelectorAll("input[type=time]")] : [];
    const sr = sheet?.getBoundingClientRect();
    const inside = (el) => {
      if (!el || !sr) return false;
      const r = el.getBoundingClientRect();
      return r.left >= sr.left - 1 && r.right <= sr.right + 1;
    };
    return {
      hasRow: !!row,
      sheetDx: sheet ? sheet.scrollWidth - sheet.clientWidth : 0,
      startInside: inputs[0] ? inside(inputs[0]) : false,
      endInside: inputs[1] ? inside(inputs[1]) : false,
    };
  });
}

async function runCase(browser, { name, width, height, fontSize, layout }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    colorScheme: "dark",
    locale: "en-US",
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();

  await page.addInitScript(
    ({ key, layout }) => {
      try {
        localStorage.setItem(key, layout);
      } catch {
        /* ignore */
      }
    },
    { key: ALLDAY_LAYOUT_KEY, layout },
  );

  await page.goto(BASE, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1000);
  await dismissCity(page);

  await page.evaluate((fs) => {
    document.documentElement.classList.add("dark");
    document.documentElement.dataset.theme = "dark";
    document.getElementById("lf-stress")?.remove();
    if (fs !== "16px") {
      const stress = document.createElement("style");
      stress.id = "lf-stress";
      stress.textContent = `
        .pill-btn, .selected-title, .allday-chip, .field, .segmented > button, .label {
          font-size: max(1em, ${fs}) !important;
        }
        input[type="time"] { font-size: ${fs} !important; }
      `;
      document.head.appendChild(stress);
    }
  }, fontSize);

  await page.waitForSelector(".cal-header", { timeout: 15000 });
  // Wait for all-day chips (starters + weather)
  await page.waitForTimeout(800);

  const home = await measureHome(page);
  const shotHome = join(OUT, `${name}-home.png`);
  await page.screenshot({ path: shotHome, fullPage: false });

  let sheet = null;
  let shotSheet = null;
  if (name.includes("large") || name.includes("android")) {
    sheet = await openQuickEntry(page);
    shotSheet = join(OUT, `${name}-quick-entry.png`);
    await page.screenshot({ path: shotSheet, fullPage: false });
  }

  await context.close();

  const homeOk =
    home.monthCompact &&
    home.monthNotHalfScreen &&
    home.plusFullyVisible &&
    home.chipsReadable &&
    home.minChipHeight >= 36 &&
    home.noTimelineOverlap &&
    home.headerOverflow <= 1 &&
    home.shellOverflow <= 1;

  const sheetOk = sheet
    ? sheet.hasRow && sheet.sheetDx <= 1 && sheet.startInside && sheet.endInside
    : true;

  return { name, homeOk, sheetOk, home, sheet, shotHome, shotSheet };
}

const cases = [
  { name: "iphone-safari-390x664-layoutC", width: 390, height: 664, fontSize: "16px", layout: "scroll_clean" },
  { name: "iphone-safari-390x664-layoutA", width: 390, height: 664, fontSize: "16px", layout: "wrap" },
  { name: "iphone-390x844-layoutC", width: 390, height: 844, fontSize: "16px", layout: "scroll_clean" },
  { name: "iphone-390x844-layoutA", width: 390, height: 844, fontSize: "16px", layout: "wrap" },
  { name: "android-large-360x740", width: 360, height: 740, fontSize: "22px", layout: "scroll_clean" },
];

const browser = await chromium.launch({ headless: true });
const results = [];
let failed = false;
try {
  for (const c of cases) {
    const r = await runCase(browser, c);
    results.push(r);
    if (!r.homeOk || !r.sheetOk) failed = true;
    console.log(JSON.stringify({ name: r.name, homeOk: r.homeOk, sheetOk: r.sheetOk, home: r.home, sheet: r.sheet }, null, 2));
  }
} finally {
  await browser.close();
}

console.log("\n=== summary ===");
for (const r of results) {
  console.log(
    `${r.name}: home=${r.homeOk ? "PASS" : "FAIL"} sheet=${r.sheetOk ? "PASS" : "FAIL"} monthW=${r.home.monthWidth?.toFixed?.(1)} chipMinH=${r.home.minChipHeight?.toFixed?.(1)} shots=${r.shotHome}${r.shotSheet ? " + " + r.shotSheet : ""}`,
  );
}
console.log(`artifacts: ${OUT}`);
if (failed) process.exitCode = 1;
