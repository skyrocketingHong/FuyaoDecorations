<p align="center">
  English | <a href="README_ZH.md">简体中文</a>
</p>

<h1 align="center">FuyaoDecorations</h1>

<p align="center">Framework-independent seasonal effects, festival artwork, solar-term scenes, and a monthly schedule calendar for browser applications.</p>

<p align="center">
  <img alt="Version 27.4.3" src="https://img.shields.io/badge/version-27.4.3-blue">
  <img alt="TypeScript ESM" src="https://img.shields.io/badge/TypeScript-ESM-3178C6">
  <img alt="Node.js >=22.13" src="https://img.shields.io/badge/Node.js-%3E%3D22.13-339933">
</p>

FuyaoDecorations is a browser decoration library built on standard DOM APIs, with no React, Svelte, or other UI framework runtime dependency. It bundles 40 effects, 48 schedule presets, and 38 illustrations covering the four seasons, 24 solar terms, and annual holidays, along with schedule matching and an interactive month calendar widget.

## Features

- **40 built-in effects and 48 presets**: Covers 4 seasonal scenes (`spring-blossoms`, `summer-pond`, `autumn-leaves`, `snowfall`), 24 solar terms, and annual holidays, paired with 38 transparent PNG and SVG illustrations.
- **Holiday schedules** use local time. Snowfall is the only season-long winter rule. The village, sleigh and snow start at 18:00 on December 24 and continue through Christmas Day. Fireworks start at 18:00 on December 31 and continue through New Year’s Day. Lunar New Year’s Eve and Spring Festival retain their own fireworks. The daily evening fireworks preset has been removed.
- **Overlapping effects and mourning**. Seasons, solar terms and festivals can appear together, with softer seasonal and solar-term borders when all three coincide. Monochrome mourning is scheduled for December 13. When active from either source it suspends every other decoration. The calendar shows scheduled intervals with mourning time removed from other effects.
- **Winter and Christmas** share a single pattern of evergreen sprigs and red and gold stars that fades toward the top. Snowflakes follow Home Assistant’s four-stage timing over 8 to 16 seconds, then bounce or melt on the snowbank.
- **Perimeter frames with tier stacking**: 12 effects ship edge frame artwork that mounts beneath active motion layers. Frames automatically stack by tier (seasons below solar terms, festivals on top) regardless of mount order, and switch to a still frame when reduced motion is enabled.
- **Shared corner layout and cross-route continuity**: Corner scenes share the four viewport corners automatically—avoiding collisions, mirroring artwork when moved to the opposite side, and pausing cleanly when all corners are full. Keeping the hosts mounted in an SPA lets snowfall, animations, and scenes run uninterrupted across routes.
- **Schedule matching and month calendar**: Matches enabled rules against local civil time across seasons, solar terms, Gregorian dates, lunar dates, and daily time windows. Includes a keyboard-navigable month calendar widget showing daily effect counts, merged time slots, and currently active effects.
- **Independent schedule and manual display**: Turn schedule display and manual display on or off independently or run both together. Manual display follows a host-ordered priority list with add/delete support, deduplicates across sources, and reorders or switches sources without remounting effects that stay active.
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
# Copy dist/fuyao-decorations-27.4.3.tgz to your application, then install it:
npm install --save-exact ./vendor/fuyao-decorations-27.4.3.tgz
```

### 2. Mount decorations

Keep two full-screen containers in the same document. Place the background host above the page background and below the content. Keep the foreground host above the UI. Both hosts need their own stacking context and must ignore pointer events. Adjust the example z-index values to fit your application.

```css
#decoration-background, #decorations { position: fixed; inset: 0; pointer-events: none; }
#decoration-background { z-index: 0; }
#content { position: relative; z-index: 1; }
#decorations { z-index: 1000; }
```

Pass the same `backgroundHost` to every effect. It holds the edges, corner scenes and pond banks. Snowflakes, petals, falling leaves, fireworks and Santa's sleigh stay in front. Omitting `backgroundHost` keeps the original single overlay.

```ts
import { mountDecoration } from "fuyao-decorations";
import "fuyao-decorations/style.css";

const host = document.querySelector<HTMLElement>("#decorations")!;
const backgroundHost = document.querySelector<HTMLElement>("#decoration-background")!;
const snow = mountDecoration(host, "snowfall", { backgroundHost });
const village = mountDecoration(host, "winter-village", { backgroundHost });

// Temporarily hide or freeze without losing animation state
snow.setPaused(true);
snow.setPaused(false);

// Clean up when unmounting or disabling an effect
village.destroy();
snow.destroy();
```

In single-page applications, place both containers in a persistent shell and key active handles by effect ID so running animations survive route changes.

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

### 4. Schedule and manual display together

Use `fuyao-decorations/display` (also exported from the package root and standalone browser `index.js`) to resolve effects under two independent switches, and `mountDecorationStage` to render the merged list. The library stores no preferences and ships no settings UI: the host owns toggles, add/delete/reorder controls, persistence, time zone, and refresh timers.

```ts
import { mountDecorationStage } from "fuyao-decorations";
import { decorationPacks } from "fuyao-decorations/catalog";
import { normalizeManualDecorationItems, selectDisplayEffects, type ManualDecorationItem } from "fuyao-decorations/display";
import type { DecorationRule } from "fuyao-decorations/schedule";
import "fuyao-decorations/style.css";

// Switch state and list order are host state; array order is the manual priority (index 0 first).
let scheduleEnabled = true;
let manualEnabled = true;
let rules: readonly DecorationRule[] = [
  { id: "winter", effect: "snowfall", enabled: true, schedule: { mode: "period", period: "winter" } },
];
let manualItems: ManualDecorationItem[] = normalizeManualDecorationItems([
  { id: "pin-pond", effect: "summer-pond" },
  { id: "pin-snow", effect: "snowfall" },
]);
const availableEffects = new Set(decorationPacks.flatMap(pack => pack.effects.map(effect => effect.id)));

const host = document.querySelector<HTMLElement>("#decorations")!;
const stage = mountDecorationStage(host, {
  backgroundHost: document.querySelector<HTMLElement>("#decoration-background")!,
  reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
});

function syncDecorations() {
  const effects = selectDisplayEffects({ rules, scheduleEnabled, manualItems, manualEnabled }, availableEffects);
  stage.update({ effects });
}
syncDecorations();

// Call from host settings handlers, then syncDecorations():
// - schedule toggle: scheduleEnabled = next;
// - manual toggle: manualEnabled = next;
// - add: manualItems = normalizeManualDecorationItems([...manualItems, { id: "pin-lantern", effect: "lantern-court" }]);
// - delete: manualItems = manualItems.filter(item => item.id !== "pin-pond");
// - priority reorder: move an item to its new index in manualItems;
// - session pause: stage.update({ effects: selectDisplayEffects({ rules, scheduleEnabled, manualItems, manualEnabled }, availableEffects), paused });
// - teardown: stage.destroy();
```

- **Switches**: `scheduleEnabled` defaults to `true` and `manualEnabled` defaults to `false`. Setting `scheduleEnabled` to `false` removes all schedule effects even when rules match; setting `manualEnabled` to `false` hides manual items. With both `false`, `selectDisplayEffects` returns `[]`.
- **Manual list and priority**: `normalizeManualDecorationItems` validates item `id` and `effect` formats, deduplicates `id` and `effect` (keeping the first, highest-priority occurrence), defaults per-item `enabled` to `true`, and keeps well-formed effect IDs from packs not currently installed. `selectDisplayEffects` filters manual items by `availableEffects` and `item.enabled !== false`.
- **Coexistence order**: Outside mourning intervals, when both switches are on, manual items come first in their given priority order, followed by active schedule effects (in `selectDecorationRules` order, honoring rule `enabled`, `dateRange`, and `now`) that are not already listed. Each effect ID appears once, even when selected by both sources. Pass `now` to evaluate against a specific local `PlainDateTime` (for example in a host's chosen time zone).
- **Shared-stage rendering**: `mountDecorationStage` uses the same foreground and optional background hosts for every effect so perimeter tiers and CSS blending apply across both sources. Reordering priority, toggling one source off, or adding/deleting items keeps existing handles and DOM nodes for effects that remain in the list. Layers and same-tier perimeter frames follow the `effects` array order (cross-tier perimeter order stays `season < solar < festival`), and earlier entries claim free corners before later ones without displacing settled corner assignments. `paused` and `reducedMotion` update in place (changing `reducedMotion` remounts handles).
- **Custom or iframe stages**: Hosts that render each effect in its own iframe or custom layout can call `selectDisplayEffects` alone and feed the ordered IDs to their own layout and `allocateDecorationCorners`. For single-effect mounts, `MountOptions.priority` and `DecorationHandle.setPriority` control free-corner competition order directly.

## Delivery modes

### Automated releases

Version 27.4.3 (1E1) adds matching build information to both archives. Run `npm run version:check` to check the root version, `buildTrain`, `build` and lockfile. Year 27 starts generation 1. Minor versions start at 0 for A, continue through Z and then AA. Patches keep the train and advance the serial. Setting `betaFrom` prefixes the serial with 9 and blocks stable publication. Browser `release.json` now includes `buildNumber` and `channel`. Existing version URLs and rollback procedures remain valid.

[GitHub Actions](.github/workflows/release.yml) runs `npm test` followed by `npm run pack` on pull requests and pushes to `main`. Packaging unpacks both archives and checks npm exports, frame scripts, browser file digests, entry points and catalog consistency before pruning old archives.

A push to `main` containing a `chore(release): Y.M.P` commit publishes the final commit in the push. For a batch of releases the newest first-parent release subject must match the package and lockfile versions. Alternatively, push a matching `vY.M.P` tag on a commit in the history of `main`, or dispatch the workflow from `main` with the full version. Use one method per version.

The stable `vY.M.P` release contains `fuyao-decorations-Y.M.P.tgz`, `fuyao-decorations-browser-Y.M.P.tgz` and `SHA256SUMS`. Only the publication job has write access. It verifies all three GitHub asset digests before publishing the draft and again after publication. Existing releases, duplicate drafts, conflicting tags and older versions block publication. If publication fails, inspect the draft, tag and digests before retrying. The workflow distributes files through this project's GitHub Releases only and never publishes to the npm registry.

FuyaoManager uses the stable browser archive under **Platform updates → Decoration package**. Publishing the archives leaves running installations unchanged.

### Standalone browser releases

If a host loads decorations directly in the browser without npm or a rebuild, generate a self-contained version directory (`browser-dist/<version>/`) with `npm run build:browser` or extract `dist/fuyao-decorations-browser-<version>.tgz`. Each directory contains the ESM runtime, catalog, scheduler, calendar, styles, and artwork.

Publish or roll back releases with `tools/publish-browser.mjs`:

```sh
# Install a release directory and atomically switch current.json
node tools/publish-browser.mjs /path/to/decorations browser-dist/27.4.3

# Roll back to a version already installed under versions/
node tools/publish-browser.mjs /path/to/decorations --activate 27.4.1
```

The publisher verifies file checksums before replacing `current.json`. Serve `current.json` with `Cache-Control: no-store` and versioned files under `versions/<version>/` with immutable caching, keeping older versions available for already-open tabs and rollbacks.

### Isolated frame hosts

For hosts that render each effect inside a sandboxed iframe rather than bundling the full renderer:

- Effects with `"script": true` (`snowfall` and `fireworks`) ship standalone frame bundles at `dist/frames/<id>.js`.
- `fuyao-decorations/frame` exports `readHostMessage` and `interactiveTargets` for validating parent-to-frame `decoration-pointer` and `decoration-pause` messages.
- `fuyao-decorations/perimeter` and `fuyao-decorations/perimeter.css` export `mountPerimeterFrame` and shared frame styles so isolated hosts can render edge plates consistently.
- If each plate set has its own iframe, put `data-no-winter-pattern` on each frame document’s `html` element. Add `fuyao-winter-pattern` to the shared background host and mark its direct iframe children with `data-frame-effect` and, while paused, `data-paused`. The host draws the pattern once. The embedded SVG requires `img-src data:`.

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

- **Library owns**: Effect catalog and presets, DOM rendering, corner allocation, perimeter frame stacking, schedule evaluation, manual/schedule display merging, shared-stage ordering, and the month calendar widget.
- **Host owns**: Settings UI (including display toggles and manual list add/delete/reorder), persistence, user permissions, time zone selection and schedule timers, theme integration, and deciding when to mount, pause, or destroy handles.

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
