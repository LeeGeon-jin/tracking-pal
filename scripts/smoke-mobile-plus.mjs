/**
 * Mobile smoke test for calendar + UX (QuickAdd create, no float on /items, larger icons).
 *   npm run build && npm run start
 *   node scripts/smoke-mobile-plus.mjs [baseUrl]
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
await context.addInitScript(() => {
  try {
    indexedDB.deleteDatabase("tracking-pal");
    localStorage.clear();
  } catch {
    /* ignore */
  }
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
  const later = page.getByRole("button", { name: /later|稍后|稍後|Maybe later/i });
  if (await later.count()) {
    await later.first().click();
    await page.waitForTimeout(400);
  }
}

await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForSelector("header.cal-header", { timeout: 30000 });
await dismissCity();
await shot("ux-01-home.png");

// Icon size check on header + buttons
const iconMetrics = await page.evaluate(() => {
  const btns = Array.from(document.querySelectorAll("header.cal-header .icon-btn"));
  const plus = btns[btns.length - 1];
  const svg = plus?.querySelector("svg");
  const floatIcons = Array.from(document.querySelectorAll(".floating-nav .icon-btn"));
  const floatSvg = floatIcons[0]?.querySelector("svg");
  const pr = plus?.getBoundingClientRect();
  return {
    plusW: pr?.width ?? 0,
    plusH: pr?.height ?? 0,
    svgW: svg ? Number(svg.getAttribute("width")) : 0,
    floatSvgW: floatSvg ? Number(floatSvg.getAttribute("width")) : 0,
  };
});
console.log("ICONS", iconMetrics);
assert(iconMetrics.plusW >= 44 && iconMetrics.plusH >= 44, "header + touch target >= 44px");
assert(iconMetrics.svgW >= 22, "header icon svg >= 22px");
assert(iconMetrics.floatSvgW >= 22, "floating nav icon svg >= 22px");

// Open + → with default starters, entry mode first; switch to New item for custom form
await page.locator("header.cal-header button.icon-btn").last().tap();
await page.waitForTimeout(500);
const newItemTab = page.getByRole("tab", { name: /new item|新建/i });
if (await newItemTab.count()) {
  await newItemTab.first().tap();
  await page.waitForTimeout(300);
}
await shot("ux-02-plus-new-item.png");

const sheet = await page.evaluate(() => {
  const modal = document.querySelector(".modal-backdrop .sheet");
  const text = modal?.textContent || "";
  const hasStartDate = /start date|开始日期|開始日期/i.test(text);
  const hasCustom = /create your own|自定义|自訂|name|名称|名稱/i.test(text);
  const hasBigItemsCta = Array.from(modal?.querySelectorAll("a,button") || []).some(
    (el) => el.textContent?.trim() === "Items" && el.className.includes("pill-accent"),
  );
  const nameInput = modal?.querySelector("input.field");
  const dateInput = modal?.querySelector('input[type="date"]');
  return {
    open: !!modal,
    hasStartDate,
    hasCustom,
    hasBigItemsCta,
    hasNameInput: !!nameInput,
    hasDateInput: !!dateInput,
    dateDefault: dateInput?.value || null,
    title: modal?.querySelector("h2")?.textContent || null,
  };
});
console.log("SHEET", sheet);
assert(sheet.open, "quick-add sheet open");
assert(sheet.hasCustom && sheet.hasNameInput, "custom item form usable in sheet");
assert(sheet.hasStartDate && sheet.hasDateInput, "start date field present for custom items");
assert(!sheet.hasBigItemsCta, "no big Items-only CTA replacing create form");

// Create a custom item in-sheet
await page.locator(".modal-backdrop input.field").first().fill("My Water");
await page.getByRole("button", { name: /save|保存|儲存/i }).last().click();
await page.waitForTimeout(700);
await shot("ux-03-after-create-item.png");

const afterCreate = await page.evaluate(() => {
  const modal = document.querySelector(".modal-backdrop .sheet");
  const text = modal?.textContent || "";
  return {
    open: !!modal,
    hasSaveEntry: /save entry|保存记录|儲存紀錄|保存記錄/i.test(text),
    hasToggle: /add entry|记录|記錄/i.test(text) && /new item|新建/i.test(text),
    selected: modal?.querySelector("select")?.value || null,
  };
});
console.log("AFTER CREATE", afterCreate);
assert(afterCreate.open && afterCreate.hasSaveEntry, "after create, switched to entry logging");

await page.getByRole("button", { name: /save entry|保存记录|儲存紀錄|保存記錄/i }).click();
await page.waitForTimeout(600);
await shot("ux-04-after-save-entry.png");

// /items must NOT show floating Today bar
await page.goto(BASE + "/items", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(800);
await dismissCity();
await shot("ux-05-items-no-float.png");

const itemsPage = await page.evaluate(() => {
  const float = document.querySelector(".floating-nav");
  const cards = Array.from(document.querySelectorAll(".list-card"));
  const last = cards[cards.length - 1];
  const lastRect = last?.getBoundingClientRect();
  const pad = getComputedStyle(document.querySelector(".page-scroll")).paddingBottom;
  return {
    hasFloatingNav: !!float,
    lastCardBottom: lastRect?.bottom ?? null,
    viewportH: window.innerHeight,
    paddingBottom: pad,
  };
});
console.log("ITEMS PAGE", itemsPage);
assert(!itemsPage.hasFloatingNav, "/items has no floating Today/shortcut bar");
// With default-enabled starters the list is longer than one viewport; scrolling is expected.
// Only fail if a floating nav would cover content (already asserted absent above).

await browser.close();

if (failures.length) {
  console.error("\nFAILED CHECKS:\n" + failures.map((f) => `- ${f}`).join("\n"));
  process.exit(1);
}
console.log("\nAll UX smoke checks passed.");
