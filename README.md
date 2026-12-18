# Sabeel Corner Brook: Prayer Times

Prayer times for the Sabeel Muslim Youth & Community Center in Corner Brook, Newfoundland, delivered as two web clients that share one set of rules:

- **A phone app**: an installable, offline-capable progressive web app (PWA) for the community.
- **A TV display**: an unattended full-screen display for the masjid's prayer hall.

Both are written in plain HTML, CSS and JavaScript, with no framework, no runtime dependencies and no server-side code.

**Live:** [phone app](https://sabeelcornerbrook.pages.dev/) · [TV display](https://sabeelcornerbrook.netlify.app/) (laid out for a 1920×1080 screen)

<p align="center">
  <img src="docs/screenshots/app-now.jpg" width="23%" alt="Phone app, Now page: next prayer, countdown and a dial showing the sky through the day">
  <img src="docs/screenshots/app-week.jpg" width="23%" alt="Phone app, Week page: one coloured strip per day with prayer times marked">
  <img src="docs/screenshots/app-year.jpg" width="23%" alt="Phone app, Year page: daylight and prayer times across the whole year">
  <img src="docs/screenshots/app-list.jpg" width="23%" alt="Phone app, List view: today's prayer times as a table">
</p>
<p align="center">
  <img src="docs/screenshots/tv-day.jpg" width="48%" alt="TV display by day: 24-hour dial, iqamah countdown and a notice card">
  <img src="docs/screenshots/tv-night.jpg" width="48%" alt="TV display at night: the same dial under a star field">
</p>

## Contents

[Overview](#overview) · [Features](#features) · [Technology](#technology) · [Architecture](#architecture) · [Engineering decisions](#engineering-decisions) · [Project structure](#project-structure) · [Running locally](#running-locally) · [Configuration](#configuration) · [Deployment](#deployment) · [Testing](#testing) · [Known limitations](#known-limitations) · [Credits and licence](#credits-and-licence)

## Overview

The five daily prayers follow the sun, so their times change every day. Each masjid also sets its own *iqamah* (when the congregational prayer begins, some minutes after the *adhan*, the call to prayer), and generic prayer apps don't know those local rules.

This project calculates the masjid's actual schedule, including iqamah times, the Friday *khutbah* (sermon) and the Hijri (Islamic) date. It shows that schedule in the prayer hall and on people's phones.

One principle shapes the design: **a wrong prayer time is worse than no prayer time.** Data that fails validation is refused, and when nothing valid is stored for today, both clients say so instead of guessing.

## Features

### Phone app (`general` branch)

- **Sky view:** Now, Week, Month and Year pages. The Now page has a dial you can turn to see other times and days.
- **List view:** Today, Week and Month as plain tables. The choice of view is remembered on the device.
- **Live countdown** to the next adhan, iqamah, khutbah or sunrise, or to the end of Isha's time.
- **Hijri calendar:** Hijri dates throughout, and a month view that shows the moon's phases.
- **Share, copy or save** a day, week, month or year as text or as images drawn on the device.
- **Offline support** through a service worker, and installation to the home screen.
- **Day and night themes** that follow sunrise and sunset in Corner Brook.
- **Accessibility support:** ARIA roles and labels, keyboard support for the dial and day card, and reduced-motion handling.

### TV display (`main` branch)

- **24-hour dial** with every prayer and iqamah time, the daylight or night remaining, and a countdown.
- **Schedule-driven screens:** iqamah countdown, "salah in progress", post-prayer remembrances, and a static screen during the Friday khutbah.
- **Year view** that alternates with the dial and charts prayer times and daylight across the year.
- **Rotating notices** chosen by Hijri month, weekday and occasion, plus animated donation posters with QR codes.
- **Unattended operation:** it retries failed downloads, and reloads itself on a new day or a new release.

<details>
<summary>TV year view</summary>

![TV year view: each column is one day, coloured from night through dawn, day and dusk](docs/screenshots/tv-year.jpg)

</details>

## Technology

| Area | What is used |
|---|---|
| Phone app | HTML, CSS and modern JavaScript; SVG and Canvas 2D; Service Worker, Web App Manifest, Web Share and View Transitions APIs |
| TV display | HTML, CSS and JavaScript in ES5 syntax, plus `fetch` and `Promise`; SVG and Canvas 2D |
| Shared rules | `logic.js`: pure functions with no DOM access, usable in a browser or Node.js |
| Storage | `localStorage` for validated prayer times; Cache Storage for the phone app's offline files |
| External data | [AlAdhan Prayer Times API](https://aladhan.com/prayer-times-api), called directly from the browser |
| Hosting | Cloudflare Pages (phone app) and Netlify (TV display), both static |
| Backend, database, frameworks, packages | None |

## Architecture

```mermaid
flowchart LR
    API["AlAdhan API"]

    subgraph TV["TV display: main branch, Netlify"]
        Logic["logic.js<br/>prayer rules and validation"]
        Screen["screen.js<br/>rendering, data, reloads"]
        Content["content.js, posters.js<br/>notices"]
        Logic --> Screen
        Content --> Screen
    end

    subgraph Phone["Phone app: general branch, Cloudflare Pages"]
        SW["sw.js<br/>service worker"]
        App["index.html<br/>UI and data layer"]
        SW --> App
    end

    API --> Screen
    API --> SW
    Logic -- "loaded at runtime" --> SW
```

**The two branches are two deployable clients, not stages of one.** Each has its own files and host, and they aren't meant to be merged.

1. **Fetch.** A client requests a month or a year of times for the masjid's coordinates.
2. **Validate and compact.** `Logic.compactDay` checks each day (format, time order, consistent UTC offsets) and keeps only the fields needed. One bad day rejects its whole month.
3. **Store.** Valid days go into `localStorage`, so later visits can draw without waiting for the network.
4. **Compute.** `Logic.compute(utc, days)` takes an instant and the stored days, and returns the full state: the current phase, what comes next, the local date and the Hijri date.
5. **Render.** Each client draws that state in its own way.

## Engineering decisions

### One source of truth for the rules

The phone app has no copy of the shared rules. It loads `logic.js` from the TV site at runtime and reads it again when someone returns to the app, so a change to the iqamah rule or Hijri date offset reaches both clients from one edit.

The trade-off is a dependency between two deployments. The service worker limits it by keeping a saved copy of `logic.js`. If the file has never loaded, the app shows its "unavailable" message and retries.

### Time without the device's time zone

The TV's browser is from 2019, so its built-in time-zone data can't be relied on if Newfoundland's daylight-saving rules change. Both clients instead use the device's UTC time plus the UTC offset AlAdhan returns with each day's times.

Daylight saving is detected by comparing the offsets of neighbouring days, so no changeover dates are hard-coded. The only assumption is that clocks change at 02:00. It also means a phone in another time zone still shows Corner Brook time.

### A pure core

`logic.js` never touches the DOM, network, storage or system clock: the current instant is an argument. Any moment can therefore be reproduced exactly, including clock changes, Fridays and month boundaries.

### Building for a weak, dated TV browser

The target is a 2020 LG TV whose browser engine is Chrome 79.

- The code sticks to ES5 syntax and avoids newer CSS.
- The dial's static parts redraw only when the day, prayer window or theme changes. The rest updates once a minute, apart from a small seconds marker.
- The year chart is painted to a canvas once a day per theme, then moved as a flat image.
- Poster animations are limited to `transform` and `opacity` on a small number of layers.

### Running unattended

- The page never reloads during a prayer, the khutbah, or the countdown to iqamah.
- Before reloading, it checks that the site is reachable, so a network outage can't leave the TV on a browser error page.
- The render loop schedules its next tick in a `finally` block, so one error can't stop the clock.

### Offline caching by type of resource

| Resource | Strategy |
|---|---|
| The page | Network first; the saved copy after 3 seconds on a weak signal, or immediately when offline |
| Prayer times and `logic.js` | Network first, then the saved copy |
| Fonts, logos, moon images | Saved copy first, refreshed in the background |

### Sharing without dependencies

Shared images are drawn with Canvas in the browser, so nothing is uploaded to a server. When several images are saved together, a small built-in ZIP writer (stored entries with CRC-32) packages them without a library.

## Project structure

### `general`: phone app

```text
├── index.html              The whole app: markup, styles, data layer and UI
├── sw.js                   Service worker: offline caching
├── manifest.webmanifest    Install metadata
├── assets/                 Fonts and logos
├── icons/                  App icons and favicon
├── moon/                   30 moon-phase images, with sources in SOURCE.txt
└── docs/screenshots/       Images used in this README
```

### `main`: TV display

```text
├── index.html              Page skeleton
├── logic.js                Shared prayer rules, validation and tunable constants
├── screen.js               Rendering, data loading, notice rotation and reloads
├── content.js              Notices, with sources and display conditions
├── posters.js              Animated donation posters (generated file)
├── style.css               Layout and animation
├── debug.js                Testing panel, active only with ?debug
├── version.txt             Release marker that tells the TV to reload
└── assets/                 Fonts and logos
```

## Running locally

You need Git, a modern browser, an internet connection and any static file server. These examples use Python 3. There is nothing to install or build.

**Phone app**

```bash
git clone -b general https://github.com/alshodary/sabeelcornerbrook.git
cd sabeelcornerbrook
python -m http.server 8000
```

Open <http://localhost:8000>. Use your browser's device emulation for the intended layout; on a desktop, the app first suggests opening it on a phone. Even when run locally, the app loads `logic.js` from the live TV site.

**TV display**

From the same clone, check out `main` in a second folder:

```bash
git worktree add ../sabeel-tv main
cd ../sabeel-tv
python -m http.server 8001
```

Open <http://localhost:8001> in a window of about 1920×1080. These URL parameters help with testing:

| Parameter | Effect |
|---|---|
| `?now=2026-12-18T12:40:00-03:30` | Shows the screen as of that moment (here, during a Friday khutbah) |
| `?view=year` | Holds the year view |
| `?debug` | Opens a panel for jumping to prayers and dates |

## Configuration

**No environment variables, API keys or secrets are needed.** AlAdhan is called without authentication.

The masjid's rules are constants at the top of `logic.js` on `main`:

| Constant | Purpose |
|---|---|
| `HIJRI_OFFSET` | Shifts the Hijri date when the community starts a month on a different day |
| `SALAH_MINUTES`, `JUMUAH_SALAH_MINUTES` | How long the TV shows "salah in progress" |
| `KHUTBAH_MINUTES`, `ADHKAR_MINUTES` | Length of the khutbah and remembrance screens |
| `ISHA_IQAMAH_EARLIEST` | Earliest allowed iqamah for Isha |
| `DST_CHANGE_HOUR` | Local hour at which clocks change |

The coordinates and calculation method are in the `PARAMS` constant, in `screen.js` on `main` and `index.html` on `general`. Adapting the project to another masjid means changing both, along with the iqamah and khutbah rules in `logic.js`.

## Deployment

| Branch | Host | URL |
|---|---|---|
| `general` | Cloudflare Pages | <https://sabeelcornerbrook.pages.dev/> |
| `main` | Netlify | <https://sabeelcornerbrook.netlify.app/> |

Each host serves its branch's files as they are. Host settings live in the Cloudflare and Netlify dashboards; this repository has no deployment configuration or CI pipeline.

Release notes for maintainers:

- **TV:** change `version.txt` with each release. A running TV checks it every 30 minutes and reloads at the next safe moment.
- **Phone app:** change `CACHE` in `sw.js` when the list of files saved at install changes.
- **`logic.js`:** changes on `main` also reach the phone app, so its exported functions must stay compatible.

## Testing

There is no automated test suite in this repository yet. Testing is manual, using the URL parameters above.

Because `logic.js` also exports a CommonJS module, its rules can be checked from Node.js without a browser. From a checkout of `main`:

```bash
node -e "const L = require('./logic.js'); console.log(L.iqamahMinutes(14 * 60 + 26) / 60)"
```

This prints `14.75`: an adhan at 2:26 PM gives an iqamah at 2:45 PM, the first quarter hour at least five minutes later.

## Known limitations

- The phone app's `index.html` is generated from a source file that isn't in this repository, so the published file is dense and holds the styles and scripts inline.
- The phone app never removes old days from `localStorage`.
- The location and masjid rules are constants, so one deployment serves one masjid.

## Credits and licence

| Material | Source |
|---|---|
| Prayer times and Hijri dates | [AlAdhan](https://aladhan.com/) |
| Moon images | [NASA's Scientific Visualization Studio](https://svs.gsfc.nasa.gov/5415); details in `moon/SOURCE.txt` |
| Fonts | [Jost](https://github.com/indestructible-type/Jost), [Amiri](https://github.com/aliftype/amiri), [Aref Ruqaa](https://github.com/alif-type/aref-ruqaa) and [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant), under the SIL Open Font License |
| Donation icon on the TV | [Phosphor Icons](https://phosphoricons.com), MIT licence |
| Qur'an and hadith texts on the TV | Cited with each notice in `content.js` |

No licence has been chosen for this project's own code, so default copyright applies. The Sabeel name and logo belong to the organization and are not offered for reuse.
