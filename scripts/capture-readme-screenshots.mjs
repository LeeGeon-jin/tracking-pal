/**
 * Capture README screenshots (390×844) with generic English demo data.
 * Run: node scripts/capture-readme-screenshots.mjs
 * Requires: npm run dev on http://localhost:3000 and Playwright Chromium.
 */
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, "../docs/screenshots");
const BASE = process.env.SCREENSHOT_BASE_URL || "http://localhost:3001";
const DEMO_TOKEN = "demo-screenshot-token-not-a-real-account";
const VIEWPORT = { width: 390, height: 844 };

function todayStr(tz = "Australia/Sydney") {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function shiftDate(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function uid(prefix, n) {
  return `${prefix}-${String(n).padStart(4, "0")}-aaaa-bbbb-cccccccccccc`;
}

function buildPayload(selectedDate) {
  const accountId = uid("acct", 1);
  const now = new Date().toISOString();
  const items = [
    {
      id: uid("item", 1),
      accountId,
      name: "Sleep quality",
      icon: "😴",
      color: "#5E5CE6",
      cadence: "daily",
      displayZone: "timeline",
      fieldType: "time_blocks",
      fieldSchema: {
        unit: "min",
        qualityMax: 5,
        allowMultiple: true,
        label: "Sleep segment",
        sourceTemplate: "sleep",
      },
      defaultTime: null,
      isRecurring: false,
      sortOrder: 1,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid("item", 2),
      accountId,
      name: "Allergy",
      icon: "🤧",
      color: "#FF9F0A",
      cadence: "daily",
      displayZone: "all_day",
      fieldType: "rating",
      fieldSchema: {
        max: 5,
        labels: ["None", "Mild", "Moderate", "Noticeable", "Severe"],
        presetTags: ["Congestion", "Sneezing", "Itchy eyes", "Rash", "Other"],
        sourceTemplate: "allergy",
      },
      defaultTime: null,
      isRecurring: false,
      sortOrder: 2,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid("item", 3),
      accountId,
      name: "Mental state",
      icon: "🧠",
      color: "#30D158",
      cadence: "daily",
      displayZone: "all_day",
      fieldType: "composite",
      fieldSchema: {
        fields: [
          { key: "energy", label: "Energy", type: "rating", max: 5 },
          { key: "mood", label: "Mood", type: "rating", max: 5 },
          { key: "focus", label: "Focus", type: "rating", max: 5 },
        ],
        sourceTemplate: "mental",
      },
      defaultTime: null,
      isRecurring: false,
      sortOrder: 3,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid("item", 4),
      accountId,
      name: "Exercise Duration",
      icon: "🏃",
      color: "#64D2FF",
      cadence: "daily",
      displayZone: "all_day",
      fieldType: "number",
      fieldSchema: {
        unit: "min",
        allowDecimals: false,
        sourceTemplate: "exercise",
      },
      defaultTime: null,
      isRecurring: false,
      sortOrder: 4,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid("item", 5),
      accountId,
      name: "Daily spending",
      icon: "💰",
      color: "#FF453A",
      cadence: "daily",
      displayZone: "all_day",
      fieldType: "number",
      fieldSchema: {
        unit: "AUD",
        presetTags: ["Food", "Transit", "Essentials", "Leisure", "Other"],
        allowDecimals: true,
        sourceTemplate: "expense",
      },
      defaultTime: null,
      isRecurring: false,
      sortOrder: 5,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const account = {
    id: accountId,
    token: DEMO_TOKEN,
    timezone: "Australia/Sydney",
    theme: "dark",
    locale: "en",
    defaultCity: "Sydney",
    defaultLat: -33.8688,
    defaultLon: 151.2093,
    reminderDailyTime: "21:30",
    reminderWeeklyRule: { weekday: 7, time: "20:00" },
    reminderMonthlyRule: { day: 1, time: "20:00" },
    createdAt: now,
    updatedAt: now,
    lastSyncedAt: null,
  };

  const entries = [];
  const weather = [];
  for (let i = 29; i >= 0; i--) {
    const date = shiftDate(selectedDate, -i);
    const allergy = 1 + ((i * 3) % 4);
    const exercise = 20 + ((i * 7) % 50);
    const spend = Math.round((18 + (i % 7) * 6.5 + (i % 3) * 4.2) * 100) / 100;
    const energy = 2 + ((i + 1) % 4);
    const mood = 2 + ((i + 2) % 4);
    const focus = 2 + ((i + 3) % 4);
    // Morning sleep block so it is visible near the top of the 24h timeline
    const sleepStart = i % 2 === 0 ? "00:30" : "01:10";
    const sleepEnd = i % 2 === 0 ? "07:15" : "07:40";
    const totalMinutes = sleepStart === "00:30" ? 6 * 60 + 45 : 6 * 60 + 30;

    entries.push({
      id: uid("enty", i * 5 + 1),
      accountId,
      itemId: items[0].id,
      entryDate: date,
      valueJson: {
        blocks: [{ start: sleepStart, end: sleepEnd }],
        totalMinutes,
        quality: 3 + (i % 3),
      },
      note: i === 0 ? "Rested well — demo" : null,
      inputMethod: "text",
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    entries.push({
      id: uid("enty", i * 5 + 2),
      accountId,
      itemId: items[1].id,
      entryDate: date,
      valueJson: { score: allergy, max: 5, tags: allergy > 2 ? ["Sneezing"] : [] },
      note: null,
      inputMethod: "text",
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    entries.push({
      id: uid("enty", i * 5 + 3),
      accountId,
      itemId: items[2].id,
      entryDate: date,
      valueJson: { energy, mood, focus },
      note: null,
      inputMethod: "text",
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    entries.push({
      id: uid("enty", i * 5 + 4),
      accountId,
      itemId: items[3].id,
      entryDate: date,
      valueJson: { value: exercise, unit: "min" },
      note: null,
      inputMethod: "text",
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    entries.push({
      id: uid("enty", i * 5 + 5),
      accountId,
      itemId: items[4].id,
      entryDate: date,
      valueJson: { value: spend, unit: "AUD", tags: ["Food"] },
      note: null,
      inputMethod: "text",
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const tempMax = 22 + (i % 6);
    const tempMin = 14 + (i % 5);
    weather.push({
      id: uid("wthr", i + 1),
      accountId,
      weatherDate: date,
      city: "Sydney",
      weatherCode: [0, 1, 2, 3, 61][i % 5],
      weatherLabel: ["Clear", "Mainly clear", "Partly cloudy", "Overcast", "Rain"][i % 5],
      tempMin,
      tempMax,
      tempAvg: (tempMin + tempMax) / 2,
      humidityAvg: 55 + (i % 20),
      fetchedAt: now,
    });
  }

  return { account, items, entries, weather };
}

async function seedDemo(page, selectedDate) {
  const payload = buildPayload(selectedDate);
  await page.evaluate(async (data) => {
    localStorage.setItem("tracking_pal_token", data.account.token);
    localStorage.setItem("tracking_pal_locale", "en");
    localStorage.setItem("tracking_pal_geo_asked", "1");
    // Wrap layout so weather + all-day items fit in the calendar screenshot
    localStorage.setItem("tracking_pal_allday_layout", "wrap");
    localStorage.setItem("tracking_pal_theme", "dark");

    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open("tracking-pal");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => resolve(open.result);
    });

    await new Promise((resolve, reject) => {
      const tx = db.transaction(
        ["account", "items", "entries", "weather", "meta"],
        "readwrite",
      );
      for (const name of ["account", "items", "entries", "weather", "meta"]) {
        tx.objectStore(name).clear();
      }
      tx.objectStore("account").put(data.account);
      for (const item of data.items) tx.objectStore("items").put(item);
      for (const entry of data.entries) tx.objectStore("entries").put(entry);
      for (const row of data.weather) tx.objectStore("weather").put(row);
      tx.objectStore("meta").put({ key: "bootstrapped", value: "1" });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, payload);
}

async function waitApp(page, hint) {
  await page.waitForLoadState("domcontentloaded");
  if (hint) {
    await page.getByText(hint, { exact: false }).first().waitFor({
      state: "visible",
      timeout: 30000,
    });
  } else {
    await page.waitForFunction(
      () => !document.body.innerText.includes("Preparing local data"),
      { timeout: 30000 },
    );
  }
  await page.waitForTimeout(600);
}

async function dismissCityIfPresent(page) {
  const later = page.getByRole("button", { name: /Maybe later/i });
  if (await later.isVisible().catch(() => false)) {
    await later.click();
    await page.waitForTimeout(250);
  }
}

async function maskSensitiveText(page) {
  await page.evaluate(() => {
    document.querySelectorAll(".break-all").forEach((el) => {
      const text = el.textContent || "";
      if (
        text.includes("token=") ||
        text.includes("/recover#") ||
        text.includes("demo-screenshot")
      ) {
        el.textContent = text
          .replace(/token=[^&\s"']+/g, "token=••••••••")
          .replace(/#[^\s"']+/g, "#••••••••")
          .replace(/demo-screenshot-token-not-a-real-account/g, "••••••••");
      }
    });
  });
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const selectedDate = todayStr();

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    locale: "en-AU",
    timezoneId: "Australia/Sydney",
    colorScheme: "dark",
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    // Hide Next.js dev indicator badge in screenshots
    const style = document.createElement("style");
    style.textContent =
      "nextjs-portal,[data-next-badge-root],[data-next-mark],[data-nextjs-toast]{display:none!important;visibility:hidden!important;}";
    document.documentElement.appendChild(style);
  });

  await page.goto(BASE, { waitUntil: "networkidle" });
  await waitApp(page);
  await dismissCityIfPresent(page);
  // Ensure Dexie schema exists before seeding
  await page.waitForFunction(() => indexedDB.databases !== undefined);
  await page.waitForTimeout(400);
  await seedDemo(page, selectedDate);

  await page.goto(BASE, { waitUntil: "networkidle" });
  await waitApp(page);
  await dismissCityIfPresent(page);
  await page.getByText("Sydney", { exact: false }).first().waitFor({
    state: "visible",
    timeout: 20000,
  });

  // Show early-morning sleep block on the timeline
  await page.evaluate(() => {
    const timeline = document.querySelector(".timeline");
    if (timeline) timeline.scrollTop = 0;
  });
  await page.waitForTimeout(500);
  await page.screenshot({
    path: path.join(OUT, "01-calendar-dark.png"),
    type: "png",
  });

  // Resolve Allergy item id from IndexedDB (starters may keep seed ids)
  const allergyId = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open("tracking-pal");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const items = await new Promise((resolve, reject) => {
      const tx = db.transaction("items", "readonly");
      const req = tx.objectStore("items").getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    const allergy = items.find(
      (i) =>
        i.name === "Allergy" ||
        i.fieldSchema?.sourceTemplate === "allergy",
    );
    return allergy?.id || null;
  });
  if (!allergyId) throw new Error("Allergy item not found after seed");
  await page.goto(`${BASE}/items/${allergyId}`, { waitUntil: "networkidle" });
  await waitApp(page, "Allergy");
  await page.getByRole("button", { name: /Export \.md/i }).waitFor({
    state: "visible",
    timeout: 15000,
  });
  await page.waitForTimeout(1200);
  await page.screenshot({
    path: path.join(OUT, "02-items-analytics.png"),
    type: "png",
  });

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  await waitApp(page, "Settings");

  await page.evaluate(async () => {
    localStorage.setItem("tracking_pal_theme", "light");
    document.documentElement.dataset.theme = "light";
    document.documentElement.classList.remove("dark");
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open("tracking-pal");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("account", "readwrite");
      const store = tx.objectStore("account");
      const getAll = store.getAll();
      getAll.onsuccess = () => {
        const acc = getAll.result[0];
        if (acc) {
          acc.theme = "light";
          store.put(acc);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload({ waitUntil: "networkidle" });
  await waitApp(page, "Theme");

  const lightBtn = page.getByRole("button", { name: /^Light$/i });
  if (await lightBtn.isVisible().catch(() => false)) {
    await lightBtn.click();
    await page.waitForTimeout(350);
  }

  // Compact + reorder so theme, A/B/C, languages, and .ics share one 844px frame
  await page.evaluate(() => {
    const pageTitle = document.querySelector(".page-title");
    const pageSub = document.querySelector(".page-sub");
    if (pageTitle) pageTitle.style.fontSize = "1.25rem";
    if (pageSub) pageSub.style.display = "none";

    const stack = document.querySelector(".px-4.space-y-6") || document.querySelector(".px-4");
    const sections = Array.from(document.querySelectorAll(".px-4 > section"));
    let layoutSection = null;
    let languageSection = null;
    let calendarSection = null;

    for (const section of sections) {
      const title = section.querySelector(".section-title")?.textContent || "";
      if (
        title.includes("Default city") ||
        title.includes("Reminders") ||
        title.includes("Account recovery")
      ) {
        section.style.display = "none";
        continue;
      }
      if (title.includes("All-day") || title.includes("layout")) layoutSection = section;
      if (title === "Language") languageSection = section;
      if (title.includes("Calendar subscription")) calendarSection = section;
    }

    if (layoutSection) {
      const options = layoutSection.querySelector(".allday-layout-options");
      if (options) {
        options.style.display = "grid";
        options.style.gridTemplateColumns = "1fr 1fr 1fr";
        options.style.gap = "0.35rem";
      }
      layoutSection.querySelectorAll(".allday-layout-option").forEach((opt) => {
        opt.style.padding = "0.35rem";
        opt.style.minHeight = "0";
        opt.style.flexDirection = "column";
        opt.style.alignItems = "stretch";
      });
      layoutSection.querySelectorAll(".allday-layout-option-desc").forEach((el) => {
        el.style.display = "none";
      });
      layoutSection.querySelectorAll(".allday-layout-option-title").forEach((el) => {
        el.style.fontSize = "0.72rem";
      });
      layoutSection.querySelectorAll(".allday-layout-preview").forEach((el) => {
        el.style.transform = "scale(0.85)";
        el.style.transformOrigin = "left top";
        el.style.margin = "0.2rem 0 0";
        el.style.width = "100%";
      });
      layoutSection.querySelectorAll(".allday-layout-mini-card").forEach((el) => {
        el.style.height = "1.15rem";
        el.style.width = "2.2rem";
      });
    }

    if (languageSection) {
      const search = languageSection.querySelector("input");
      if (search) search.style.display = "none";
      const chips = languageSection.querySelector(".flex.flex-wrap");
      if (chips) {
        chips.style.maxHeight = "4.2rem";
        chips.style.overflow = "hidden";
        chips.style.gap = "0.25rem";
      }
      languageSection.querySelectorAll(".chip").forEach((chip) => {
        chip.style.padding = "0.12rem 0.4rem";
        chip.style.fontSize = "0.64rem";
      });
    }

    if (calendarSection) {
      const help = calendarSection.querySelector("p");
      if (help) help.style.display = "none";
      const url = calendarSection.querySelector(".break-all");
      if (url) url.style.display = "none";
      calendarSection.querySelectorAll(".pill-btn, a.pill-btn").forEach((btn) => {
        btn.style.padding = "0.35rem 0.55rem";
        btn.style.fontSize = "0.74rem";
      });
      const actions = calendarSection.querySelector(".flex.flex-col");
      if (actions) actions.style.gap = "0.35rem";
      // Place calendar subscription directly under language for the frame
      if (languageSection && languageSection.nextElementSibling !== calendarSection) {
        languageSection.after(calendarSection);
      }
    }

    if (stack) {
      stack.style.display = "flex";
      stack.style.flexDirection = "column";
      stack.style.gap = "0.5rem";
      stack.style.paddingBottom = "0.35rem";
    }

    const header = document.querySelector(".cal-header");
    if (header) header.style.marginBottom = "0.25rem";

    const root = document.querySelector(".page-scroll");
    if (root) root.scrollTop = 0;
  });
  await maskSensitiveText(page);
  await page.waitForTimeout(400);

  await page.screenshot({
    path: path.join(OUT, "03-settings-light.png"),
    type: "png",
  });

  await browser.close();
  console.log("Wrote screenshots to", OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
