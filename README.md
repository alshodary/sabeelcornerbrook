# Sabeel Corner Brook: Prayer Times

Prayer times for the Sabeel Muslim Youth & Community Center in Corner Brook, Newfoundland, from one static site with three parts:

- **`/app/`**: an installable, offline-capable web app for phones, tablets and computers.
- **`/tv/`**: a full-screen display that runs unattended on the masjid's TV.
- **`/`**: a small router that sends smart TVs to `/tv/` and everyone else to `/app/`.

Both apps use the same rules and settings from `core/`. Everything is plain HTML, CSS and JavaScript: no framework, no npm packages, no database and no server of our own, apart from the router.

**Live:** <https://sabeelcornerbrook.pages.dev/>

<p align="center">
  <img src="docs/screenshots/app-now.jpg" width="23%" alt="Web app, Now page: next prayer, countdown and a dial showing the sky through the day">
  <img src="docs/screenshots/app-week.jpg" width="23%" alt="Web app, Week page: one coloured strip per day with prayer times marked">
  <img src="docs/screenshots/app-year.jpg" width="23%" alt="Web app, Year page: daylight and prayer times across the year">
  <img src="docs/screenshots/app-list.jpg" width="23%" alt="Web app, List view: today's prayer times as a table">
</p>
<p align="center">
  <img src="docs/screenshots/tv-day.jpg" width="48%" alt="TV display by day: 24-hour dial, iqamah countdown and a notice card">
  <img src="docs/screenshots/tv-night.jpg" width="48%" alt="TV display at night: the same dial under a star field">
</p>

## Contents

[Overview](#overview) · [Features](#features) · [Architecture](#architecture) · [Project structure](#project-structure) · [Where to make a change](#where-to-make-a-change) · [Running locally](#running-locally) · [Testing](#testing) · [Build](#build) · [Deployment](#deployment) · [Engineering decisions](#engineering-decisions) · [Credits and licence](#credits-and-licence)

## Overview

The five daily prayers follow the sun, so their times change every day. Each masjid also sets its own *iqamah* (when the congregational prayer begins, some minutes after the *adhan*, the call to prayer), and generic prayer apps don't know those local rules.

This project calculates the masjid's actual schedule, including iqamah times, the Friday *khutbah* (sermon) and the Hijri (Islamic) date. It shows that schedule in the prayer hall and on people's phones.

One rule shapes the design: **a wrong prayer time is worse than no prayer time.** Data that fails validation is refused, and when nothing valid is stored for today, both apps say so instead of guessing.

## Features

### Web app (`/app/`)

- **Sky view:** Now, Week, Month and Year pages. The Now page has a dial you can turn to see other times and days.
- **List view:** Today, Week and Month as plain tables. The choice of view is remembered on the device.
- **Live countdown** to the next adhan, iqamah, khutbah or sunrise, or to the end of Isha's time.
- **Hijri calendar** throughout, with a month view of the moon's phases.
- **Share, copy or save** a day, week, month or year as text or as images drawn on the device.
- **Offline support and installation** to the home screen.
- **Day and night themes** that follow sunrise and sunset in Corner Brook.
- **Accessibility support:** ARIA roles and labels, keyboard support for the dial and day card, and reduced-motion handling.

### TV display (`/tv/`)

- **24-hour dial** with every prayer and iqamah time, the daylight or night remaining, and a countdown.
- **Schedule-driven screens:** iqamah countdown, "salah in progress", post-prayer remembrances, and a still screen during the Friday khutbah.
- **Year view** that alternates with the dial and charts prayer times and daylight across the year.
- **Rotating notices** chosen by Hijri month, weekday and occasion, plus animated donation posters with QR codes.
- **Unattended operation:** it retries failed downloads, and reloads itself on a new day or a new release, never during a prayer.

<details>
<summary>TV year view</summary>

![TV year view: each column is one day, coloured from night through dawn, day and dusk](docs/screenshots/tv-year.jpg)

</details>

## Architecture

```mermaid
flowchart LR
    Visitor["Visitor"] --> Router["functions/index.js<br/>router for /"]
    Router -- "smart TV" --> TV["/tv/<br/>TV display"]
    Router -- "everyone else" --> App["/app/<br/>web app + service worker"]

    subgraph Core["/core/ (shared by both apps)"]
        Config["config.js<br/>settings"]
        Logic["logic.js<br/>prayer rules"]
        Content["content.js<br/>notices"]
    end

    Config --> Logic
    Logic --> TV
    Content --> TV
    Logic --> App
    API["AlAdhan API"] --> TV
    API --> App
```

Each app follows the same steps:

1. **Fetch** a month or a year of prayer times for the masjid's coordinates from the [AlAdhan API](https://aladhan.com/prayer-times-api), straight from the browser.
2. **Validate and compact.** `Logic.compactDay` checks each day (format, time order, consistent UTC offsets) and keeps only what's needed. One bad day rejects its whole month.
3. **Store** the valid days in `localStorage`, so later visits can draw without waiting for the network.
4. **Compute.** `Logic.compute(utc, days)` takes an instant and the stored days, and returns the full state: the current phase, what comes next, the local date and the Hijri date.
5. **Draw.** Each app shows that state in its own way.

## Project structure

```text
├── core/                    Shared by both apps. ES5 only (the TV loads it)
│   ├── config.js            Every masjid setting: AlAdhan query, iqamah/khutbah/salah rules, Hijri offset, DST
│   ├── logic.js             The prayer rules: pure functions, no DOM, network, storage or clock
│   └── content.js           Notices for the TV: ahadith, ayat and donation posters, with sources
├── webapp/                  Served at /app/
│   ├── index.html           The whole app: markup, styles and scripts
│   ├── sw.js                Service worker (offline), scope /app/
│   ├── manifest.webmanifest Install metadata
│   └── assets/ icons/ moon/ Fonts, logos, app icons, moon-phase images (sources in moon/SOURCE.txt)
├── tv/                      Served at /tv/. ES5 only
│   ├── index.html           Page skeleton
│   ├── screen.js            Drawing, data loading, notice rotation, safe reloads
│   ├── style.css            Layout and animation
│   ├── posters.js           Animated donation posters (generated)
│   ├── version.txt          Replaced at build time; a change makes the TV reload
│   ├── assets/              Fonts and logos
│   └── dev/debug.js         Testing panel; never in the build
├── functions/index.js       Cloudflare Pages Function: the device router for /
├── scripts/build.mjs        Builds dist/ (see Build)
├── tests/                   Node tests for the rules, settings and router; never in the build
└── docs/screenshots/        Images for this README
```

## Where to make a change

| To change | Edit |
|---|---|
| Iqamah, khutbah, salah or adhkar timings, the Hijri offset, the location or the calculation method | `core/config.js` |
| How prayer times are worked out | `core/logic.js` |
| Notices on the TV | `core/content.js` |
| The web app's look or behaviour | `webapp/index.html` |
| Which files the web app keeps offline | `webapp/sw.js` (then bump `CACHE`) |
| The TV's look or behaviour | `tv/screen.js`, `tv/style.css`, `tv/index.html` |
| Which devices count as a TV | `TV_AGENTS` in `functions/index.js` |

After changing anything in `core/`, run `node --test`.

**ES5 only in `core/` and `tv/`.** The masjid's TV runs a 2019 browser engine (Chrome 79). Use `var` and `function`: no arrow functions, `const`/`let`, template literals, classes, spread, `?.`, `??` or `import`/`export`. Load files with classic `<script>` tags. The build checks this and fails if newer syntax appears. `webapp/` may use modern JavaScript, because the TV never loads it.

**Adding a TV.** Add a regular expression to `TV_AGENTS` in `functions/index.js` and a matching case in `tests/router.test.mjs`. Keep it specific: plain `Tizen`, for example, also matches Samsung phones and watches.

## Running locally

You need Node.js 22 or newer and an internet connection; the apps fetch times from AlAdhan.

```bash
git clone https://github.com/alshodary/sabeelcornerbrook.git
cd sabeelcornerbrook
node scripts/build.mjs
npx wrangler pages dev dist
```

Open <http://localhost:8788>. Wrangler (Cloudflare's local server, fetched by `npx` on first use) runs the router too. Check the router with a pretend device:

```bash
curl -sI -A "Mozilla/5.0 (Web0S; Linux/SmartTV)" http://localhost:8788/   # Location: /tv/
curl -sI -A "Mozilla/5.0 (iPhone)" http://localhost:8788/                 # Location: /app/
```

Useful URL parameters:

| Address | Effect |
|---|---|
| `/?device=tv` or `/?device=app` | Choose the app instead of letting the router guess |
| `/tv/?now=2026-12-18T12:40:00-03:30` | Show the TV as of that moment (here, during a Friday khutbah) |
| `/tv/?view=year` | Hold the TV's year view |
| `/tv/?nav=1` | Show a small link from the TV to the web app |

**TV testing panel.** `/tv/?debug` loads `tv/dev/debug.js`, which isn't in the build. Serve the repository itself instead of `dist/` (for example `python -m http.server`) and open `/tv/?debug`.

## Testing

```bash
node --test
```

This runs every `*.test.*` file in `tests/` with Node's built-in test runner:

| File | Checks |
|---|---|
| `logic-check.test.js` | The rules against 15 real AlAdhan days (`days.json`): iqamah times, the Isha floor, Friday and the khutbah in both time zones, the March and November clock changes, the Hijri date turning at Maghrib, refusing damaged data |
| `config.test.js` | The AlAdhan query built from `config.js`, the Hijri offset at 0, +1 and −1, and that no other file keeps its own copy of a setting |
| `router.test.mjs` | Phones, tablets, computers, search engines, empty and unknown agents go to `/app/`; LG (including the masjid TV's own agent), Samsung, Sony, Fire TV, HbbTV and Chromecast go to `/tv/`; overrides; no open redirects |

The apps themselves have no automated UI tests in this repository. Check them in a browser with the URL parameters above.

## Build

`node scripts/build.mjs` uses only Node's built-in modules and writes `dist/`, which is never committed:

| In `dist/` | From |
|---|---|
| `app/`, `tv/`, `core/` | `webapp/`, `tv/`, `core/`, without `dev/` folders or dotfiles |
| `tv/version.txt` | A hash of `core/` and `tv/`. Any change to either makes running TVs reload at the next safe moment |
| `_routes.json` | Runs the router only for `/`; everything else is served as static files |
| `robots.txt` | Allows all crawlers. `/app/` is the canonical, indexable page; `/tv/` is `noindex` |
| `sw.js` | The self-removing service worker (below) |

The build fails with a message if a required file is missing, or if the code the TV loads uses newer syntax than ES5. That check skips comments and strings; it is a quick safety net, not a parser. A failed build can leave a partial `dist/`, so rebuild before serving it.

**Why `dist/sw.js` stays.** Before the move to `/app/`, the web app's service worker lived at `/sw.js` and controlled the whole site. On phones that installed it, it would keep serving the old cached page at `/`, past the router. Browsers check that address for updates, so the build puts a replacement there. It deletes the old caches, unregisters itself and reloads the page. Keep it permanently: it costs nothing, and some phones may not visit for months.

## Deployment

The site is hosted on **Cloudflare Pages** from the `main` branch, with these build settings:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Build command | `node scripts/build.mjs` |
| Build output directory | `dist` |
| Root directory | the repository root, so `functions/` is found |

Every push to `main` builds and deploys. Cloudflare keeps earlier deployments, so a bad release can be rolled back from its dashboard.

| Branch | Holds |
|---|---|
| `main` | This project |
| `tv` | The TV display before the restructure, kept for reference |
| `webapp` | The web app before the restructure, kept for reference |

## Engineering decisions

### One copy of every rule and setting

Before the restructure, the AlAdhan query existed twice and the web app loaded the TV's `logic.js` from another domain. Now both apps load `core/` from the same site, and a test fails if any other file keeps its own copy of a setting. `logic.js` reads `config.js` each time it needs a value, so when someone returns to the app, a newly loaded `config.js` (for example a changed Hijri offset) takes effect without a page reload.

### Time without the device's time zone

The TV's browser has 2019 time-zone data, which would be wrong if Newfoundland changed its daylight-saving rules. Both apps instead use the device's UTC time plus the UTC offset AlAdhan returns with each day. Daylight saving is detected by comparing neighbouring days' offsets, so no changeover dates are written into the code; the only assumption is that clocks change at 02:00. A phone in another time zone still shows Corner Brook time.

### A pure core

`logic.js` never touches the DOM, network, storage or clock: the current instant is an argument. Any moment can be reproduced exactly in a test, including clock changes, Fridays and month boundaries.

### Routing on the server, not in the page

Only the router at `/` runs any code on Cloudflare. It answers with a `302` to one of two fixed paths, marked `Cache-Control: no-store` and `Vary: User-Agent` so no cache serves one device's answer to another. Search engines are sent to `/app/` like any phone.

### Offline without serving bad data

The web app's service worker keeps the last good copy of each file. It saves only successful answers, and for scripts only real JavaScript, so a 404, an error page or HTML in place of `logic.js` never replaces a working copy.

| Resource | Strategy |
|---|---|
| The page | Network first; the saved copy after 3 seconds on a weak signal, or at once offline |
| Prayer times and `/core/` | Network first, then the last good copy |
| Fonts, logos, moon images | Saved copy first, refreshed in the background |

### Built for a weak TV

- The dial's static parts redraw only when the day, prayer window or theme changes; the rest updates once a minute, apart from a small seconds marker.
- The year chart is painted to a canvas once a day, then moved as a flat image.
- Poster animations use only `transform` and `opacity`, on few layers.
- The page never reloads during a prayer, the khutbah or the countdown to iqamah, and checks the site is reachable before reloading, so an outage can't leave the TV on an error page.

## Credits and licence

| Material | Source |
|---|---|
| Prayer times and Hijri dates | [AlAdhan](https://aladhan.com/) |
| Moon images | [NASA's Scientific Visualization Studio](https://svs.gsfc.nasa.gov/5415); details in `webapp/moon/SOURCE.txt` |
| Fonts | [Jost](https://github.com/indestructible-type/Jost), [Amiri](https://github.com/aliftype/amiri), [Aref Ruqaa](https://github.com/alif-type/aref-ruqaa) and [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant), under the SIL Open Font License |
| Donation icon on the TV | [Phosphor Icons](https://phosphoricons.com), MIT licence |
| Qur'an and hadith texts on the TV | Cited with each notice in `core/content.js` |

No licence has been chosen for this project's own code, so default copyright applies. The Sabeel name and logo belong to the organization and are not offered for reuse.
