<p align="center">English · <a href="README_ZH.md">简体中文</a></p>

<div align="center">
  <h1>FuyaoDecorations</h1>
  <p>Seasonal decoration layers, festival artwork and a monthly schedule calendar for browser applications.</p>
  <img alt="npm package version 27.2.1" src="https://img.shields.io/badge/version-27.2.1-blue">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-ESM-blue">
</div>

## Get started

Build and pack with Node 22.13 or newer and `tar`. `npm run pack` writes the npm and standalone browser archives to `dist/` and removes older FuyaoDecorations archives there once both new files are ready. Copy the npm tarball to the consuming application and reference it with a `file:` dependency.

```sh
npm ci
npm test
npm run pack
# Copy dist/fuyao-decorations-27.2.1.tgz to the consuming application's vendor directory, then run there.
npm install --save-exact ./vendor/fuyao-decorations-27.2.1.tgz
```

```ts
import { mountDecoration } from "fuyao-decorations";
import "fuyao-decorations/style.css";

// One container for every effect: fixed, above the top layer of the application, transparent to input.
const host = document.querySelector<HTMLElement>("#decorations")!;
const snow = mountDecoration(host, "snowfall");
const village = mountDecoration(host, "winter-village");

snow.setPaused(true);
snow.setPaused(false);
// Destroy both handles when the decoration host unmounts.
village.destroy();
snow.destroy();
```

Mount every effect into one container and keep it in a persistent shell. The module orders its own layers and perimeter frames inside the container, so the host only places the container above its own top layer: `position: fixed; inset: 0; z-index: <above your top layer>; pointer-events: none`.

Corner scenes share the four corners of the document. They keep an assigned corner while active, try the opposite side first when their preferred corner is occupied, and wait in a paused state when all four are occupied. Built-in artwork can mirror on a side change. Each handle can pause or destroy its own layer. In a single-page application, mount decorations in a persistent shell and keep active instances keyed by effect ID so snowfall, flyovers, and other animations continue across routes. To hide a layer temporarily, call `setPaused(true)` and resume it with `setPaused(false)`.

## Perimeter frames

An effect can ship perimeter plates: transparent PNGs named `<id>-top.png`, `<id>-left.png`, `<id>-right.png` and `<id>-bottom.png` in the directory of the effect in the pack's asset folder, each below 256 KiB. The build registers the sides an effect has, and `mountDecoration` mounts them below the layers in a stage shared by the container, so petals, snow, fireworks and corner scenes stay in front. Twelve effects ship plates: the seasonal effects `spring-blossoms`, `snowfall` and `autumn-leaves` with four each, `summer-pond` with three and keeps its lotus banks as the bottom of its frame; the festival effects `winter-village` and `lantern-court`; and the solar terms `solar-dongzhi`, `solar-xiaohan`, `solar-dahan`, `solar-lichun`, `solar-yushui` and `solar-jingzhe`.

The top and bottom plates each hang twice from the same picture: once from the left edge and once from the right. Below the wide breakpoints only the left half shows and spans the whole edge at its own proportions. From 1280px wide, or from 960px at an aspect ratio of 18:10 and wider, both halves show and keep to their edges at the responsive width of the pond banks, each fading out towards the middle, so neither end of the edge shrinks away from the viewport or ends in a cut. Side plates sit centred against the left and right edges and recede on narrow screens. A slow breeze moves the plates only while the system allows motion, and the two halves of a plate move in phase.

Inside the stage a frame takes the z-index of its tier, so frames stack season (`spring-blossoms`, `summer-pond`, `autumn-leaves`, `snowfall`) under solar terms under festival effects whatever order the host mounts effects in. While a solar term or festival decoration of the container is showing, the season frame steps back. While a festival decoration is showing, the solar term frame softens and sways out of step with it.

Under reduced motion the plates stay and the breeze stops. An effect that is otherwise motion only, such as `spring-blossoms`, then shows its plates and nothing else, so `supportsReducedMotion` returns `true` for it once it has plates.

`fuyao-decorations/perimeter` exports `mountPerimeterFrame(root, id, frameLayers, tier)`, and `fuyao-decorations/perimeter.css` holds the layout and motion of the plates. Hosts that render one effect per isolated frame and write the frame document themselves reuse both.

## Isolated frame entries

An effect whose manifest entry sets `"script": true` ships a standalone frame entry at `dist/frames/<id>.js`. A host that renders one effect per isolated frame delivers the effect with its own archive instead of bundling the renderer: it writes the theme and the scriptless fallback into the frame document, includes the entry as the frame's only script, and keeps the frame without network, storage, credentials or a bridge to the application.

The entry accepts two messages from its direct parent window and discards everything else:

| Message | Fields |
|---|---|
| `decoration-pointer` | `phase` (`down`, `move`, `up`, `cancel`), `x`, `y`, `pointerId`, `buttons` |
| `decoration-pause` | `paused` |

The host forwards pointer positions only for a primary mouse press that starts away from controls, embedded frames and pictures. `fuyao-decorations/frame` exports that target list as `interactiveTargets` and the message reader `readHostMessage`. The frame sends nothing back. `snowfall` replaces its fallback flakes with the drawn field and takes drags through these messages. `fireworks` adds its canvas before the static illustration, which yields once the first frame is drawn. Both entries read the initial pause state from `data-motion-paused` on the document root and stay at the fallback under reduced motion.

The SVG corner frost of `snowfall` yields to perimeter plates mounted along the same edge. A host that mounts the plates of a `snowfall` frame beside it writes the plated edges to `data-plated-edges` on the document root, as a space-separated list of `top` and `bottom`; the entry then draws no corner frost along those edges, so the frost does not appear twice.

## Independent browser releases

Extract `dist/fuyao-decorations-browser-<version>.tgz` or run `npm run build:browser` to generate `browser-dist/<version>/` locally. The version directory contains the ESM runtime, catalog, scheduler, month calendar, stylesheet and artwork. The browser can import the release directly without npm or a host rebuild. A same-origin host can serve the publishing directory as `/decorations/`.

```sh
# Run as the operator who owns the trusted serving directory.
node tools/publish-browser.mjs /srv/fuyao-admin/decorations browser-dist/27.2.1
# On rollback, point to a complete release already installed in versions/.
node tools/publish-browser.mjs /srv/fuyao-admin/decorations --activate 27.2.1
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
| `src/entries/` | Frame entry sources, bundled to `dist/frames/<id>.js` |
| `packs/decoration.seasonal/` | Unified seasonal effects, festival and solar term artwork, generators and presets |
| `tools/build-resources.mjs` | Asset URL registry, scoped browser CSS and frame entries |
| `tools/pack-layout.mjs` | Directory layout of the pack assets and the reader shared by the builds |
| `tests/` | Calendar, rendering lifecycle, stacking, motion and frame message tests |

The files of each effect sit in one directory of `packs/decoration.seasonal/assets/`, three levels deep: `season/spring`, `season/summer`, `season/autumn` and `season/winter` hold the seasonal scenes, `solar/<term>` the twenty-four solar terms and `festival/<id>` the festival effects. `decorations.json` stays at the root. The top level is the frame tier of the effect. The build fails on a file outside the directory of its effect, on a base name shared by two directories and on a file that belongs to no effect, so a consumer may resolve a pack asset by its base name and keep the directory it finds it in.

After changing solar term source drawings, run `npm run generate:solar`; it writes the stylesheet and, for a term without a PNG print, the SVG into the directory of that term. Run `npm test` before packaging. Use the same npm tarball for bundled consumers and build an independent release from the same source version for compatible browser hosts. Robot Platform reads the pack assets and the frame entries to build its signed decoration archives.

The package uses standard DOM APIs with no React or Svelte dependency. It includes 40 effects, 46 presets and 38 illustrations (transparent PNGs and SVGs). The applications own their settings UI, persistence and authorization. [Attribution and dependencies](NOTICE.md)
