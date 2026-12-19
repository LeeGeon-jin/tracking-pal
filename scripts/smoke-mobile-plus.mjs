/**
 * Mobile smoke test for the calendar "+" quick-add sheet.
 * Run against a local server: npm run build && npm run start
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
  // Deny geolocation so city prompt appears after first boot path.
  permissions: [],
});
const page = await context.newPage();

const failures = [];
function assert(cond, msg) {
  if (!cond) failures.push(msg);
  console.log(cond ? `PASS  ${msg}` : `FAIL  ${msg}`);
}

async function shot(name) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

// Force account/init 503 path is already the local default without DATABASE_URL.
page.on("response", async (res) => {
  if (res.url().includes("/api/account/init")) {
    console.log(`api/account/init -> ${res.status()}`);
  }
});

await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForSelector("header.cal-header", { timeout: 30000 });
await shot("smoke-01-loaded.png");

// Measure shell vs viewport — shell must not grow past the viewport.
const metrics = await page.evaluate(() => {
  const shell = document.querySelector(".phone-shell");
  const plus = document.querySelector('header.cal-header button[aria-label]');
  const buttons = Array.from(document.querySelectorAll("header.cal-header button.icon-btn"));
  const addBtn = buttons[buttons.length - 1];
  const floating = document.querySelector(".floating-nav");
  const city = document.querySelector(".modal-backdrop");
  const shellRect = shell?.getBoundingClientRect();
  const addRect = addBtn?.getBoundingClientRect();
  const floatRect = floating?.getBoundingClientRect();
  const hit = addBtn
    ? document.elementFromPoint(
        addRect.left + addRect.width / 2,
        addRect.top + addRect.height / 2,
      )
    : null;
  return {
    viewportH: window.innerHeight,
    shellH: shellRect?.height ?? null,
    shellTop: shellRect?.top ?? null,
    addTop: addRect?.top ?? null,
    addInView: !!addRect && addRect.top >= 0 && addRect.bottom <= window.innerHeight,
    floatBottom: floatRect?.bottom ?? null,
    floatInView: !!floatRect && floatRect.top >= 0 && floatRect.bottom <= window.innerHeight + 1,
    cityOpen: !!city,
    cityTitle: city?.querySelector("h2")?.textContent || null,
    hitClass: hit?.className || hit?.tagName || null,
    hitIsAdd: hit === addBtn || addBtn?.contains(hit),
  };
});
console.log("METRICS", JSON.stringify(metrics, null, 2));
assert(metrics.shellH <= metrics.viewportH + 1, "phone-shell height <= viewport");
assert(metrics.addInView, "+ button is in viewport");
assert(metrics.floatInView, "floating nav is in viewport");

// Dismiss city setup if present (should be ON-SCREEN now).
if (metrics.cityOpen) {
  const later = page.getByRole("button", { name: /later|稍后|稍後|Maybe later/i });
  assert(await later.isVisible(), "city sheet Later button visible on-screen");
  await later.click();
  await page.waitForTimeout(400);
}
await shot("smoke-02-after-city-dismiss.png");

// Tap + and verify quick-add sheet opens immediately.
const addBtn = page.locator("header.cal-header button.icon-btn").last();
await addBtn.tap();
await page.waitForTimeout(500);
await shot("smoke-03-quick-add-open.png");

const afterOpen = await page.evaluate(() => {
  const modal = document.querySelector('.modal-backdrop [role="dialog"], .modal-backdrop .sheet');
  const title = document.querySelector(".modal-backdrop h2")?.textContent || null;
  const rect = modal?.getBoundingClientRect();
  return {
    open: !!modal,
    title,
    top: rect?.top ?? null,
    bottom: rect?.bottom ?? null,
    inView: !!rect && rect.top < window.innerHeight && rect.bottom > 0,
    text: document.querySelector(".modal-backdrop")?.textContent?.slice(0, 240) || null,
  };
});
console.log("AFTER OPEN", JSON.stringify(afterOpen, null, 2));
assert(afterOpen.open, "quick-add sheet mounted");
assert(afterOpen.inView, "quick-add sheet visible in viewport");
assert(/quick|entry|快速|快速记录|クイック/i.test(afterOpen.title || ""), "quick-add title shown");

// Enable a starter template from the empty state, then save.
const enableBtn = page.locator(".modal-backdrop button", { hasText: /enable|启用|啟用|有効/i }).first();
if (await enableBtn.count()) {
  await enableBtn.click();
  await page.waitForTimeout(600);
  await shot("smoke-04-after-enable-template.png");
}

const saveBtn = page.getByRole("button", { name: /save entry|保存|儲存|保存记录/i });
assert(await saveBtn.isVisible(), "save entry button visible after enabling template");
await saveBtn.click();
await page.waitForTimeout(800);
await shot("smoke-05-after-save.png");

const afterSave = await page.evaluate(() => ({
  modalOpen: !!document.querySelector(".modal-backdrop"),
}));
assert(!afterSave.modalOpen, "sheet closed after save");

// Re-open + to confirm it still works with existing items.
await addBtn.tap();
await page.waitForTimeout(400);
await shot("smoke-06-reopen.png");
const reopen = await page.evaluate(() => {
  const modal = document.querySelector(".modal-backdrop .sheet");
  const rect = modal?.getBoundingClientRect();
  return {
    open: !!modal,
    inView: !!rect && rect.top < window.innerHeight && rect.bottom > 0,
    hasSave: !!Array.from(document.querySelectorAll(".modal-backdrop button")).find((b) =>
      /save|保存|儲存/i.test(b.textContent || ""),
    ),
  };
});
assert(reopen.open && reopen.inView, "re-open + shows sheet in viewport");
assert(reopen.hasSave, "re-open sheet has save with existing items");

// Smoke other header / floating controls aren't dead.
await page.locator(".modal-backdrop button", { hasText: /close|关闭|關閉|閉じる/i }).first().click();
await page.waitForTimeout(300);

const searchBtn = page.locator("header.cal-header button.icon-btn").nth(0);
// header has link, search button, add button — search is the first button
const headerButtons = page.locator("header.cal-header button.icon-btn");
await headerButtons.nth(0).tap(); // search
await page.waitForTimeout(300);
const searchOpen = await page.locator('input[placeholder*="Search"], input.field').first().isVisible();
assert(searchOpen, "search icon toggles search field");

const todayVisible = await page.locator(".floating-nav button").first().isVisible();
assert(todayVisible, "Today floating pill visible");
await page.locator(".floating-nav button").first().tap();
await page.waitForTimeout(200);

const monthLink = page.locator('header.cal-header a.pill-btn[href="/month"]');
assert(await monthLink.isVisible(), "month-back pill visible");

await browser.close();

if (failures.length) {
  console.error("\nFAILED CHECKS:\n" + failures.map((f) => `- ${f}`).join("\n"));
  process.exit(1);
}
console.log("\nAll mobile smoke checks passed.");
