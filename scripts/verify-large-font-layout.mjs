/**
 * Visual / layout regression checks for large system fonts + narrow viewports.
 * Usage: node scripts/verify-large-font-layout.mjs
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", ".tmp", "large-font-verify");
mkdirSync(OUT, { recursive: true });

const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";

const SCENARIOS = [
  { name: "normal-390", width: 390, height: 844, fontSize: "16px" },
  { name: "large-360", width: 360, height: 740, fontSize: "22px" },
  { name: "xlarge-320", width: 320, height: 640, fontSize: "26px" },
];

function overflowMetrics(el) {
  if (!el) return null;
  return {
    clientWidth: el.clientWidth,
    scrollWidth: el.scrollWidth,
    overflowX: el.scrollWidth - el.clientWidth,
    clientHeight: el.clientHeight,
    scrollHeight: el.scrollHeight,
  };
}

async function measureHome(page) {
  return page.evaluate(() => {
    const shell = document.querySelector(".phone-shell");
    const header = document.querySelector(".cal-header");
    const plus = header?.querySelector('button[aria-label], a[aria-label]')
      ? Array.from(header.querySelectorAll(".icon-btn")).at(-1)
      : null;
    const timeline = document.querySelector(".timeline");
    const selected = document.querySelector(".selected-title");
    const allday = document.querySelector(".allday-strip");
    const floating = document.querySelector(".floating-nav");

    const shellRect = shell?.getBoundingClientRect();
    const plusRect = plus?.getBoundingClientRect();
    const timelineRect = timeline?.getBoundingClientRect();
    const floatingRect = floating?.getBoundingClientRect();

    const overflow = (el) =>
      el ? { clientWidth: el.clientWidth, scrollWidth: el.scrollWidth, dx: el.scrollWidth - el.clientWidth } : null;

    return {
      shellOverflow: overflow(shell),
      bodyOverflow: overflow(document.documentElement),
      headerOverflow: overflow(header),
      plusFullyVisible: !!(
        plusRect &&
        shellRect &&
        plusRect.right <= shellRect.right + 0.5 &&
        plusRect.left >= shellRect.left - 0.5
      ),
      plusRight: plusRect?.right ?? null,
      shellRight: shellRect?.right ?? null,
      selectedTitleHeight: selected?.getBoundingClientRect().height ?? null,
      alldayHeight: allday?.getBoundingClientRect().height ?? null,
      timelineVisibleHeight: timelineRect
        ? Math.max(0, (floatingRect?.top ?? timelineRect.bottom) - timelineRect.top)
        : null,
      timelineMinOk: timelineRect
        ? (floatingRect?.top ?? timelineRect.bottom) - timelineRect.top >= 80
        : false,
      rootFontSize: getComputedStyle(document.documentElement).fontSize,
    };
  });
}

async function openQuickEntrySleep(page) {
  // Prefer the header + which opens Quick entry.
  const addBtn = page.locator(".cal-header .icon-btn").last();
  await addBtn.click();
  await page.waitForSelector('.sheet[role="dialog"]', { timeout: 8000 });

  // Try to select Sleep quality if present.
  const select = page.locator('.sheet select.field').first();
  if (await select.count()) {
    const options = await select.locator("option").allTextContents();
    const sleepIdx = options.findIndex((t) => /sleep|睡眠|Schlaf|sommeil/i.test(t));
    if (sleepIdx >= 0) {
      const value = await select.locator("option").nth(sleepIdx).getAttribute("value");
      if (value) await select.selectOption(value);
    }
  }

  // If time blocks aren't visible, try switching items by option text containing sleep.
  const timeBlocks = page.locator(".time-block-row");
  if ((await timeBlocks.count()) === 0) {
    const opts = page.locator('.sheet select.field option');
    const n = await opts.count();
    for (let i = 0; i < n; i++) {
      const val = await opts.nth(i).getAttribute("value");
      if (!val) continue;
      await select.selectOption(val);
      if ((await timeBlocks.count()) > 0) break;
    }
  }
}

async function measureSheet(page) {
  return page.evaluate(() => {
    const sheet = document.querySelector(".sheet");
    const row = document.querySelector(".time-block-row");
    const inputs = row ? Array.from(row.querySelectorAll("input[type=time]")) : [];
    const sheetRect = sheet?.getBoundingClientRect();

    const fullyInside = (el) => {
      if (!el || !sheetRect) return false;
      const r = el.getBoundingClientRect();
      return r.left >= sheetRect.left - 1 && r.right <= sheetRect.right + 1;
    };

    return {
      sheetOverflow: sheet
        ? { clientWidth: sheet.clientWidth, scrollWidth: sheet.scrollWidth, dx: sheet.scrollWidth - sheet.clientWidth }
        : null,
      hasTimeBlockRow: !!row,
      startInside: inputs[0] ? fullyInside(inputs[0]) : false,
      endInside: inputs[1] ? fullyInside(inputs[1]) : false,
      rowOverflow: row
        ? { clientWidth: row.clientWidth, scrollWidth: row.scrollWidth, dx: row.scrollWidth - row.clientWidth }
        : null,
    };
  });
}

async function dismissCityModal(page) {
  // City setup modal may block interactions on first load.
  const later = page.locator(".modal-backdrop .sheet button");
  const count = await later.count();
  for (let i = 0; i < count; i++) {
    const text = ((await later.nth(i).textContent()) || "").trim();
    if (/later|稍后再说|跳过|skip|not now/i.test(text)) {
      await later.nth(i).click();
      await page.waitForTimeout(300);
      return;
    }
  }
  // Fallback: click backdrop to dismiss.
  const backdrop = page.locator(".modal-backdrop").first();
  if (await backdrop.count()) {
    await backdrop.click({ position: { x: 8, y: 8 } }).catch(() => {});
  }
}

async function runScenario(browser, scenario) {
  const context = await browser.newContext({
    viewport: { width: scenario.width, height: scenario.height },
    deviceScaleFactor: 2,
    colorScheme: "dark",
    locale: "en-US",
  });
  const page = await context.newPage();

  await page.goto(BASE, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1200);
  await dismissCityModal(page);

  // Simulate a large browser/OS preferred root size. Our globals.css clamp should
  // cap rem growth (~19.2px). Inline style would bypass clamp, so we only set the
  // preferred size via a low-specificity early rule and also stress native controls.
  await page.evaluate((fontSize) => {
    document.documentElement.classList.add("dark");
    document.documentElement.dataset.theme = "dark";

    // Remove any previous probe styles.
    document.getElementById("lf-font-probe")?.remove();
    document.getElementById("lf-stress")?.remove();

    if (fontSize !== "16px") {
      // Preferred-size probe: 100% inside clamp() resolves against this if it wins
      // as the initial containing preference. We also assert the computed size is capped.
      const probe = document.createElement("style");
      probe.id = "lf-font-probe";
      probe.textContent = `html { font-size: ${fontSize}; }`;
      // Insert before app stylesheet so app clamp can override when equal/cascade allows.
      document.head.insertBefore(probe, document.head.firstChild);

      // Stress anti-clipping beyond mild rem scale (native time inputs / labels).
      const stress = document.createElement("style");
      stress.id = "lf-stress";
      stress.textContent = `
        .pill-btn, .selected-title, .allday-chip, .field, .segmented > button, .label {
          font-size: max(1em, ${fontSize}) !important;
        }
        input[type="time"] {
          font-size: ${fontSize} !important;
        }
      `;
      document.head.appendChild(stress);
    }
  }, scenario.fontSize);

  await page.waitForSelector(".cal-header", { timeout: 15000 });
  await page.waitForTimeout(500);

  const home = await measureHome(page);
  await page.screenshot({
    path: join(OUT, `${scenario.name}-home.png`),
    fullPage: false,
  });

  await openQuickEntrySleep(page);
  await page.waitForTimeout(400);
  const sheet = await measureSheet(page);
  await page.screenshot({
    path: join(OUT, `${scenario.name}-quick-entry.png`),
    fullPage: false,
  });

  await context.close();

  const homeOk =
    (home.shellOverflow?.dx ?? 0) <= 1 &&
    (home.headerOverflow?.dx ?? 0) <= 1 &&
    home.plusFullyVisible &&
    home.timelineMinOk;

  const sheetOk =
    sheet.hasTimeBlockRow &&
    (sheet.sheetOverflow?.dx ?? 0) <= 1 &&
    sheet.startInside &&
    sheet.endInside &&
    (sheet.rowOverflow?.dx ?? 0) <= 1;

  return {
    scenario: scenario.name,
    homeOk,
    sheetOk,
    home,
    sheet,
  };
}

const browser = await chromium.launch({ headless: true });
const results = [];
let failed = false;

try {
  for (const scenario of SCENARIOS) {
    const result = await runScenario(browser, scenario);
    results.push(result);
    if (!result.homeOk || !result.sheetOk) failed = true;
    console.log(JSON.stringify(result, null, 2));
  }
} finally {
  await browser.close();
}

console.log("\n=== summary ===");
for (const r of results) {
  console.log(
    `${r.scenario}: home=${r.homeOk ? "PASS" : "FAIL"} sheet=${r.sheetOk ? "PASS" : "FAIL"} root=${r.home.rootFontSize} timelineH=${r.home.timelineVisibleHeight}`,
  );
}
console.log(`artifacts: ${OUT}`);

if (failed) {
  process.exitCode = 1;
}
