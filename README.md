<p align="center">English · <a href="README_ZH.md">简体中文</a></p>

<div align="center">
  <h1>FuyaoDecorations</h1>
  <p>Seasonal decoration layers, festival artwork and a monthly schedule calendar for browser applications.</p>
  <img alt="npm package version 27.0.3" src="https://img.shields.io/badge/version-27.0.3-blue">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-ESM-blue">
</div>

## Get started

Build and pack the module with Node 22.13 or newer. Install that tarball in the application or store it in the application's dependency directory and reference it with a `file:` dependency.

```sh
npm ci
npm test
npm pack
# Run in the consuming application after copying the package.
npm install --save-exact ./vendor/fuyao-decorations-27.0.3.tgz
```

```ts
import { mountDecoration } from "fuyao-decorations";
import "fuyao-decorations/style.css";

const snow = mountDecoration(document.body, "snowfall");
const village = mountDecoration(document.body, "winter-village");

snow.setPaused(true);
snow.setPaused(false);
// Destroy both handles when the decoration host unmounts.
village.destroy();
snow.destroy();
```

Corner scenes share the four corners of the document. They keep an assigned corner while active, try the opposite side first when their preferred corner is occupied, and wait in a paused state when all four are occupied. Built-in artwork can mirror on a side change. Each handle can pause or destroy its own layer. In a single-page application, mount decorations in a persistent shell and keep active instances keyed by effect ID so snowfall, flyovers, and other animations continue across routes. To hide a layer temporarily, call `setPaused(true)` and resume it with `setPaused(false)`.

## Independent browser releases

Run `npm run build:browser` to create `browser-dist/<version>/`, containing the ESM runtime, catalog, scheduler, month calendar, stylesheet and artwork. The browser can import the release directly without npm or a host rebuild. A same-origin host can serve the publishing directory as `/decorations/`.

```sh
# Run as the operator who owns the trusted serving directory.
node tools/publish-browser.mjs /srv/fuyao-admin/decorations browser-dist/27.0.3
# On rollback, point to a complete release already installed in versions/.
node tools/publish-browser.mjs /srv/fuyao-admin/decorations --activate 27.0.3
```

The publisher verifies file checksums and atomically replaces `current.json`; a version already installed can only be activated again with identical contents. Serve the pointer with `Cache-Control: no-store` and versioned files with immutable caching. Hosts read `current.json` once per document, then load `versions/<version>/index.js` and `versions/<version>/style.css` before enabling the release. Keep prior versions available for open pages and rollback. FuyaoManager uses its bundled package as a fallback. Serve releases from an operator-owned directory outside website builds and user uploads.

## Schedules and month calendar

`fuyao-decorations/catalog` provides the built-in effect manifests and presets. `fuyao-decorations/schedule` matches enabled rules against a local civil time and returns different effects in stacking order. It supports seasons, solar terms, Gregorian and lunar dates, and time windows. The host chooses the time zone and stores its schedule.

```ts
import { mountDecorationCalendar } from "fuyao-decorations/calendar-widget";
import "fuyao-decorations/calendar-widget.css";

const calendar = mountDecorationCalendar(document.querySelector<HTMLElement>("#calendar")!, {
  locale: "en-US",
  timeZone: "Asia/Shanghai",
  rules: [{ id: "winter", effect: "snowfall", enabled: true, schedule: { mode: "period", period: "winter" } }],
  labels: new Map([["snowfall", "Snowfall"]]),
});

// Reconcile the visible calendar after a host saves its configuration.
// calendar.update({ rules, labels });
// calendar.destroy() when leaving the view.
```

The month grid counts distinct effects scheduled on each date. The selected date lists each effect once with its local time slots, including the portion of an overnight rule within that date. Today's list marks effects that are active now in the host's time zone. Arrow keys move between dates.

## Build and maintain

| Path | Contents |
|---|---|
| `src/` | ESM TypeScript effects, schedule matcher and calendar |
| `packs/decoration.festivals/` | Festival scenes, solar term scene generators and presets |
| `packs/decoration.snow/` | Four seasonal scenes and presets |
| `tools/build-resources.mjs` | Asset URL registry and scoped browser CSS |
| `tests/` | Calendar, rendering lifecycle, stacking and motion tests |

After changing solar term source drawings, run `npm run generate:solar`. Run `npm test` before packaging. Use the same npm tarball for bundled consumers and build an independent release from the same source version for compatible browser hosts. Robot Platform reads the pack assets to build its signed decoration archives.

The package uses standard DOM APIs with no React or Svelte dependency. It includes 40 effects, 46 presets and 38 SVG illustrations. The applications own their settings UI, persistence and authorization. [Attribution and dependencies](NOTICE.md)
