# Tracking Pal

**A customizable long-term personal tracking calendar — log what matters, on a familiar day timeline.**

👉 **Try it now: https://tracking-pal.vercel.app** — free, open source, no app download, no sign-up, no ads. Works on iOS, Android, and desktop browsers.

Tracking Pal is a mobile-first PWA for everyday habits, health, mood, spending, sleep, and anything else you want to follow over months or years. Open the week calendar, jot or speak an entry on the 24-hour timeline, and watch live trends build themselves. Weather, temperature, and humidity land automatically for your suburb. Your data stays in a no-login token account with local cache and optional cloud sync — export a Markdown report whenever you want a deeper look.

<p align="center">
  <table>
    <tr>
      <td align="center" width="33%">
        <img src="docs/screenshots/01-calendar-dark.png" width="240" alt="Dark-mode calendar with weather, all-day items, and a sleep time-block on the 24-hour timeline">
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/02-items-analytics.png" width="240" alt="Item analytics with live trend chart and Markdown report export">
      </td>
      <td align="center" width="33%">
        <img src="docs/screenshots/03-settings-light.png" width="240" alt="Light-mode Settings with theme, layout A/B/C, languages, and calendar subscription">
      </td>
    </tr>
  </table>
</p>

## Highlights

- 📅 **Calendar + 24h timeline** — iOS-style week strip, all-day strip, and a vertical day timeline with live “now” line.
- 🧩 **Fully customizable tracking items** — daily, weekly-by-weekday, or monthly cadence, optional start dates, and your own field types (time blocks, numbers, ratings, tags, text, check-ins, composites).
- 🌤️ **Automatic daily weather** — temperature and humidity for your suburb/town (Open-Meteo).
- ⌨️🎙️ **Typing & browser-native voice-to-text** — quick entry from the keyboard or Web Speech API.
- 📈 **Live analytics & `.md` report export** — per-item trends, stats, weather comparison, plus global reports.
- 📆 **iOS & Google Calendar `.ics` subscription** — subscribe to reminder events without leaving the app.
- 🔐 **No-login permanent token account** — local IndexedDB cache first; optional Neon cloud sync and recovery link.
- 🎨 **Light & dark themes** + configurable **A / B / C** all-day strip layouts.
- 🌍 **35 UI languages.**
- 🆓 **Free and open source** (Apache-2.0).

## Features

- Mobile-first shell (safe-area aware) with week home, month view, Items, Reports, Settings, and account recovery
- Starter templates you can enable in one tap: Sleep quality, Allergy, Mental state, Daily spending, Exercise Duration — then edit or archive freely
- Custom items: name, icon, color, cadence (`daily` / `weekly` with weekday / `monthly`), display zone (`all_day` / `timeline`), field type, optional default time, recurring marker, optional start date
- Quick-add sheet on the calendar: pick an item or create one without leaving the day view; voice notes via browser speech recognition
- All-day strip layouts: **A · Wrap**, **B · Scrollbar**, **C · Clean scroll** (previews in Settings)
- Daily weather card (code, temp range, humidity, city) with suburb/town/postcode search and optional geolocation
- Per-item analytics: coverage, streak, averages/totals, trend chart, weather correlation, history edit; **Copy .md** / **Export .md**
- Global `/reports` Markdown export across items and date ranges
- Reminders: daily / weekly / monthly times; Web Push when VAPID is configured; downloadable reminder `.ics` fallback
- Calendar subscription feed: `GET /api/calendar.ics?token=…` for Apple Calendar (`webcal://`) and Google Calendar
- Local-first Dexie (IndexedDB) + optional Neon Postgres sync (`POST /api/sync`); permanent recovery URL `/recover#<token>`
- PWA: web manifest + service worker (offline app shell); install to home screen on iOS/Android
- i18n: 35 locales under `src/lib/i18n/messages/`; auto-detect on first open; `npm run verify:i18n` checks key parity

## Quick start

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
npm run verify:i18n
```

Copy `.env.example` to `.env.local` if you want cloud sync, Web Push, or cron reminders. Without `DATABASE_URL`, the app still runs fully on local IndexedDB.

```bash
# optional: push Drizzle schema to Neon
npm run db:push
```

## Project layout

- `src/app/` — App Router pages (`/`, `/month`, `/items`, `/items/[id]`, `/reports`, `/settings`, `/recover`) and API routes
- `src/components/calendar/` — week strip, all-day strip, 24h timeline, quick-add sheet, floating nav
- `src/components/settings/` — all-day layout A/B/C previews
- `src/components/common/` — app shell, theme, i18n, city setup, providers
- `src/lib/local/` — Dexie DB, account token, items/entries, sync, weather cache
- `src/lib/analytics/` — trend stats and Markdown export
- `src/lib/calendar/` — `.ics` feed helpers
- `src/lib/i18n/` — locales, detection, 35 message packs
- `src/lib/db/` — Drizzle schema + Neon client
- `src/lib/templates/` — starter item templates
- `src/hooks/useSpeech.ts` — browser voice-to-text
- `public/` — PWA manifest, service worker, icons
- `drizzle/` — SQL migrations
- `scripts/` — i18n verify, ICS tests, smoke helpers, screenshot capture
- `docs/screenshots/` — README product shots

## Deployment (Vercel)

Set these environment variables (never commit real values):

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | no* | Neon Postgres URL. Optional for local-first; required for cloud sync / multi-device restore |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | no | Web Push VAPID public key |
| `VAPID_PRIVATE_KEY` | no | Web Push VAPID private key (`npx web-push generate-vapid-keys`) |
| `CRON_SECRET` | no | Protects `GET /api/cron/reminders` (`Authorization: Bearer …` or `?secret=`) |

\*Without `DATABASE_URL`, sync and account APIs return 503; the UI keeps working offline in IndexedDB.

`vercel.json` schedules the reminders cron once daily on the Hobby plan. Point an external cron at the same route if you need a tighter cadence.

## License

Apache-2.0
