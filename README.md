<p align="center">
  English | <a href="README_ZH.md">简体中文</a>
</p>

<h1 align="center">FuyaoDecorations</h1>

<p align="center">Framework-independent seasonal effects, festival artwork, solar-term scenes, and a monthly schedule calendar for browser applications.</p>

<p align="center">
  <img alt="Version 27.2.1" src="https://img.shields.io/badge/version-27.2.1-blue">
  <img alt="TypeScript ESM" src="https://img.shields.io/badge/TypeScript-ESM-3178C6">
  <img alt="Node.js >=22.13" src="https://img.shields.io/badge/Node.js-%3E%3D22.13-339933">
</p>

FuyaoDecorations is a browser decoration library built on standard DOM APIs, with no React, Svelte, or other UI framework runtime dependency. It bundles 40 effects, 46 schedule presets, and 38 illustrations covering the four seasons, 24 solar terms, and 12 festivals, along with schedule matching and an interactive month calendar widget.

## Features

- **40 built-in effects and 46 presets**: Covers 4 seasonal scenes (`spring-blossoms`, `summer-pond`, `autumn-leaves`, `snowfall`), 24 solar terms, and 12 festivals, paired with 38 transparent PNG and SVG illustrations.
- **Perimeter frames with tier stacking**: 12 effects ship edge frame artwork that mounts beneath active motion layers. Frames automatically stack by tier (seasons below solar terms, festivals on top) regardless of mount order, and switch to a still frame when reduced motion is enabled.
- **Shared corner layout and cross-route continuity**: Corner scenes share the four viewport corners automatically—avoiding collisions, mirroring artwork when moved to the opposite side, and pausing cleanly when all corners are full. Keeping one persistent container in an SPA lets snowfall, animations, and scenes run uninterrupted across routes.
- **Schedule matching and month calendar**: Matches enabled rules against local civil time across seasons, solar terms, Gregorian dates, lunar dates, and daily time windows. Includes a keyboard-navigable month calendar widget showing daily effect counts, merged time slots, and currently active effects.
- **Flexible delivery**: Install as a local npm tarball, publish versioned standalone browser releases with atomic activation and rollback, or load prebuilt frame scripts in sandboxed hosts.

## Requirements

- **Build and packaging**: Node.js 22.13 or newer, plus `tar` (used by `npm run pack`).
- **Runtime**: Modern browser supporting standard DOM APIs and ES modules.

## Quick start

### 1. Build and install

Build, test, and package locally, then install the generated npm tarball in your application:

```sh
npm ci
npm test
npm run pack
# Copy dist/fuyao-decorations-27.2.1.tgz to your application, then install it:
npm install --save-exact ./vendor/fuyao-decorations-27.2.1.tgz
```

### 2. Mount decorations

Mount every effect into a single fixed, non-interactive overlay container above your application's highest layer (`position: fixed; inset: 0; z-index: <above your UI>; pointer-events: none`). The library manages layer order, corner allocation, and perimeter frame stacking inside that container.

```ts
import { mountDecoration } from "fuyao-decorations";
import "fuyao-decorations/style.css";

const host = document.querySelector<HTMLElement>("#decorations")!;
const snow = mountDecoration(host, "snowfall");
const village = mountDecoration(host, "winter-village");

// Temporarily hide or freeze without losing animation state
snow.setPaused(true);
snow.setPaused(false);

// Clean up when unmounting or disabling an effect
village.destroy();
snow.destroy();
```

In single-page applications, place `#decorations` in a persistent shell and key active handles by effect ID so running animations survive route changes.

### 3. Schedule rules and month calendar

Use `fuyao-decorations/catalog` for built-in effect manifests and presets, `fuyao-decorations/schedule` to evaluate active effects for a given time zone, and `fuyao-decorations/calendar-widget` to render a monthly overview:

```ts
import { mountDecorationCalendar } from "fuyao-decorations/calendar-widget";
import "fuyao-decorations/calendar-widget.css";

const calendar = mountDecorationCalendar(document.querySelector<HTMLElement>("#calendar")!, {
  locale: "en-US",
  timeZone: "Asia/Shanghai",
  rules: [
    { id: "winter", effect: "snowfall", enabled: true, schedule: { mode: "period", period: "winter" } },
  ],
  labels: new Map([["snowfall", "Snowfall"]]),
});

// Refresh after saving schedule changes:
// calendar.update({ rules, labels });
// Clean up when leaving the view:
// calendar.destroy();
```

Each calendar cell shows how many distinct effects are scheduled for that day. Selecting a date lists each effect with its local time windows (splitting overnight rules at midnight) and highlights effects active right now. Arrow keys move across days and weeks.

## Delivery modes

### Standalone browser releases

If a host loads decorations directly in the browser without npm or a rebuild, generate a self-contained version directory (`browser-dist/<version>/`) with `npm run build:browser` or extract `dist/fuyao-decorations-browser-<version>.tgz`. Each directory contains the ESM runtime, catalog, scheduler, calendar, styles, and artwork.

Publish or roll back releases with `tools/publish-browser.mjs`:

```sh
# Install a release directory and atomically switch current.json
node tools/publish-browser.mjs /path/to/decorations browser-dist/27.2.1

# Roll back to a version already installed under versions/
node tools/publish-browser.mjs /path/to/decorations --activate 27.2.1
```

The publisher verifies file checksums before replacing `current.json`. Serve `current.json` with `Cache-Control: no-store` and versioned files under `versions/<version>/` with immutable caching, keeping older versions available for already-open tabs and rollbacks.

### Isolated frame hosts

For hosts that render each effect inside a sandboxed iframe rather than bundling the full renderer:

- Effects with `"script": true` (`snowfall` and `fireworks`) ship standalone frame bundles at `dist/frames/<id>.js`.
- `fuyao-decorations/frame` exports `readHostMessage` and `interactiveTargets` for validating parent-to-frame `decoration-pointer` and `decoration-pause` messages.
- `fuyao-decorations/perimeter` and `fuyao-decorations/perimeter.css` export `mountPerimeterFrame` and shared frame styles so isolated hosts can render edge plates consistently.

## Tech stack

| Area | Choice |
| --- | --- |
| Runtime | Standard DOM APIs, ES Modules (framework-independent) |
| Language | TypeScript 5.9 |
| Calendar and time | `tyme4ts` (lunar calendar & solar terms), `@js-temporal/polyfill` |
| Build and CSS | `tsc`, `esbuild`, `PostCSS` |
| Testing | Node.js built-in test runner, `jsdom` |

## Architecture

FuyaoDecorations separates visual rendering and calendar logic from host application concerns:

- **Library owns**: Effect catalog and presets, DOM rendering, corner allocation, perimeter frame stacking, schedule evaluation, and the month calendar widget.
- **Host owns**: Settings UI, persistence, user permissions, time zone selection, theme integration, and deciding when to mount, pause, or destroy handles.

```mermaid
flowchart LR
  Assets["packs/decoration.seasonal/ (manifests, presets, artwork)"] --> Build["Build and Pack (tools/)"]
  Core["src/ (renderer, perimeter, schedule, calendar)"] --> Build
  Entries["src/entries/ (frame scripts)"] --> Build
  Build --> Npm["npm tarball (dist/fuyao-decorations-*.tgz)"]
  Build --> Browser["Browser release (browser-dist/version/)"]
  Build --> Frames["Frame scripts (dist/frames/*.js)"]
```

## Project structure

```text
src/                         Core ESM TypeScript renderer, schedule matcher, and calendar
├── entries/                 Standalone iframe entry sources bundled to dist/frames/
packs/decoration.seasonal/   Authoritative effect manifest, presets, generators, and artwork
└── assets/                  Three-tier asset tree: season/, solar/, and festival/
tools/                       Resource indexing, browser release builder, packer, and publisher
tests/                       Lifecycle, stacking, motion, calendar, and package tests
licenses/                    Third-party dependency license texts
```

### Common commands

| Command | Purpose |
| --- | --- |
| `npm run build` | Compile TypeScript, index assets, scope CSS, and bundle frame entries |
| `npm run build:browser` | Build the standalone browser release under `browser-dist/<version>/` |
| `npm test` | Build and run the test suite |
| `npm run pack` | Generate npm and browser `.tgz` archives in `dist/` and prune older archives |
| `npm run generate:solar` | Regenerate solar-term stylesheets and SVGs after editing source drawings |

## Attribution and license

Third-party dependency licenses and artwork credits are listed in [NOTICE.md](NOTICE.md) and [licenses/](licenses/).

This package is private (`UNLICENSED`) and is retained for in-project distribution unless explicitly authorized.

## AI-assisted development

This project was developed with assistance from generative AI.

[![Vibe PR](https://raw.githubusercontent.com/fenxer/llm-things/main/stickers/vibe-pr.svg)](https://github.com/fenxer/llm-things/blob/main/stickers/vibe-pr.svg)
