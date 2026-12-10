import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { mountDecoration, supportsReducedMotion } from "../dist/index.js";
import { decorationPacks } from "../dist/catalog.js";
import { allocateDecorationCorners, preferredDecorationCorner, shouldMirrorDecoration } from "../dist/placement.js";

test("unified catalog exposes seasonal and festival effects with all presets", () => {
  assert.deepEqual(decorationPacks.map(pack => pack.id), ["decoration.seasonal"]);
  const effects = decorationPacks[0].effects;
  assert.equal(new Set(effects.map(effect => effect.id)).size, 40);
  const presets = effects.flatMap(effect => effect.presets ?? []);
  assert.equal(presets.length, 46);
  assert.equal(presets.filter(preset => preset.default !== false).length, 43);
});

test("layers coexist and keep their nodes when paused or removed in any order", () => {
  const dom = new JSDOM('<main id="host"></main>', { pretendToBeVisual: true });
  const host = dom.window.document.querySelector("#host");
  const winter = mountDecoration(host, "snowfall");
  const summer = mountDecoration(host, "summer-pond");
  const autumn = mountDecoration(host, "autumn-leaves");
  const crystal = host.querySelector(".platform-snow-crystal");
  assert.ok(crystal);
  assert.equal(host.children.length, 3);
  assert.ok(host.querySelector('.pond-bank .pond-frog-air'));
  assert.equal(host.querySelectorAll('.autumn-leaves .season-particle').length, 32);
  winter.setPaused(true);
  assert.equal(host.querySelector(".platform-snow-crystal"), crystal);
  summer.destroy();
  assert.equal(host.children.length, 2);
  winter.setPaused(false);
  assert.equal(host.querySelector(".platform-snow-crystal"), crystal);
  autumn.destroy();
  winter.destroy();
  assert.equal(host.children.length, 0);
  dom.window.close();
});

test("reduced motion keeps the pond and memorial while suppressing falling effects", () => {
  const dom = new JSDOM('<main></main>');
  const host = dom.window.document.querySelector("main");
  const pond = mountDecoration(host, "summer-pond", { reducedMotion: true });
  const snow = mountDecoration(host, "snowfall", { reducedMotion: true });
  assert.equal(supportsReducedMotion("memorial-day"), true);
  assert.equal(host.querySelector('[data-fuyao-effect=snowfall]').hidden, true);
  assert.ok(host.querySelector(".pond-still"));
  snow.destroy();
  pond.destroy();
  dom.window.close();
});

test("corner artwork fills four corners, keeps instances and assigns a freed corner to the waiting artwork", () => {
  const dom = new JSDOM("<main></main><aside></aside>", { pretendToBeVisual: true });
  const doc = dom.window.document;
  const effects = ["solar-lichun", "dragon-regatta", "winter-village", "harbour-shift", "solar-lidong"];
  const handles = effects.map((effect, index) => mountDecoration(doc.querySelector(index ? "aside" : "main"), effect));
  const layers = effects.map(effect => doc.querySelector(`[data-fuyao-effect="${effect}"]`));
  const artwork = layers.map(layer => layer.querySelector(".decoration-illustration"));
  const corners = () => layers.map(layer => layer.dataset.decorationCorner);
  try {
    assert.deepEqual(corners(), ["bottom-right", "bottom-left", "top-right", "top-left", undefined]);
    assert.deepEqual(layers.map(layer => layer.hasAttribute("data-decoration-mirrored")), [false, true, false, true, false]);
    assert.ok(layers.slice(0, 4).every(layer => layer.hasAttribute("data-decoration-shared-row")));
    assert.equal(layers[4].hasAttribute("data-paused"), true);

    handles[0].setPaused(true);
    handles[4].setPaused(false);
    assert.deepEqual(corners(), ["bottom-right", "bottom-left", "top-right", "top-left", undefined]);
    assert.equal(layers[4].hasAttribute("data-paused"), true);

    handles[0].destroy();
    assert.deepEqual(corners().slice(1), ["bottom-left", "top-right", "top-left", "bottom-right"]);
    assert.equal(layers[4].hasAttribute("data-paused"), false);
    assert.deepEqual(layers.slice(1).map(layer => layer.querySelector(".decoration-illustration")), artwork.slice(1));

    handles[1].destroy();
    assert.equal(layers[4].hasAttribute("data-decoration-shared-row"), false);
    assert.equal(layers[4].dataset.decorationCorner, "bottom-right");
  } finally {
    for (const handle of handles) handle.destroy();
    dom.window.close();
  }
});

test("custom artwork retains its original orientation when relocated to the opposite side", () => {
  const dom = new JSDOM("<main></main>", { pretendToBeVisual: true });
  const host = dom.window.document.querySelector("main");
  const initial = mountDecoration(host, "dragon-regatta");
  const custom = mountDecoration(host, "winter-village", { assetUrl: "https://example.test/artwork.svg" });
  try {
    const layer = host.querySelector('[data-fuyao-effect="winter-village"]');
    assert.equal(layer.dataset.decorationCorner, "bottom-left");
    assert.equal(layer.hasAttribute("data-decoration-side-changed"), true);
    assert.equal(layer.hasAttribute("data-decoration-mirrored"), false);
    assert.equal(layer.querySelector(".decoration-illustration").getAttribute("src"), "https://example.test/artwork.svg");
  } finally {
    custom.destroy();
    initial.destroy();
    dom.window.close();
  }
});

test("motion restrictions keep corner artwork positions stable and hidden flight takes no corner", () => {
  const dom = new JSDOM("<main></main>", { pretendToBeVisual: true });
  const { window } = dom;
  const host = window.document.querySelector("main");
  const forced = Object.assign(new window.EventTarget(), { matches: false });
  const reduced = Object.assign(new window.EventTarget(), { matches: true });
  window.matchMedia = query => query.includes("forced-colors") ? forced : reduced;
  const handles = ["santa-flight", "solar-lichun", "dragon-regatta"].map(effect => mountDecoration(host, effect));
  const [flight, spring, dragon] = host.children;
  try {
    assert.equal(flight.hidden, true);
    assert.equal(flight.dataset.decorationCorner, undefined);
    assert.equal(spring.hidden, false);
    assert.equal(dragon.hidden, false);
    assert.equal(spring.dataset.decorationCorner, "bottom-right");
    assert.equal(dragon.dataset.decorationCorner, "bottom-left");

    forced.matches = true;
    forced.dispatchEvent(new window.Event("change"));
    assert.ok([...host.children].every(layer => layer.hidden));

    forced.matches = false;
    forced.dispatchEvent(new window.Event("change"));
    assert.equal(flight.hidden, true);
    assert.equal(spring.hidden, false);
    assert.equal(dragon.hidden, false);
    assert.equal(spring.dataset.decorationCorner, "bottom-right");
    assert.equal(dragon.dataset.decorationCorner, "bottom-left");
  } finally {
    for (const handle of handles) handle.destroy();
    window.close();
  }
});

test("the shared allocator preserves still-valid assignments and respects host corner choices", () => {
  assert.equal(preferredDecorationCorner("lantern-court"), "top-left");
  assert.equal(preferredDecorationCorner("snowfall"), undefined);
  assert.equal(shouldMirrorDecoration("solar-lidong"), true);
  assert.equal(shouldMirrorDecoration("solar-unknown"), false);
  const previous = new Map([["original", "bottom-left"], ["removed", "top-right"]]);
  const result = allocateDecorationCorners([
    { key: "new", preferred: "bottom-left" },
    { key: "original", preferred: "bottom-right" },
    { key: "restricted", preferred: "top-left", corners: ["top-right"] },
  ], previous);
  assert.deepEqual(result, new Map([["original", "bottom-left"], ["new", "bottom-right"], ["restricted", "top-right"]]));
});

test("transparent PNG decorations wire layered motion plates while preserving SVG fallback scenes", () => {
  const dom = new JSDOM("<main></main>", { pretendToBeVisual: true });
  const host = dom.window.document.querySelector("main");
  const santa = mountDecoration(host, "santa-flight");
  const lantern = mountDecoration(host, "lantern-court");
  const chunfen = mountDecoration(host, "solar-chunfen");
  const lichun = mountDecoration(host, "solar-lichun");
  const liqiu = mountDecoration(host, "solar-liqiu");
  const customSvg = mountDecoration(host, "solar-dahan", { assetUrl: "https://example.test/solar-dahan.svg" });
  try {
    const santaImg = host.querySelector('[data-fuyao-effect="santa-flight"] .decoration-illustration');
    assert.match(santaImg.getAttribute("src"), /santa-flight\.png\?no-inline$/);

    const lanternScene = host.querySelector('[data-fuyao-effect="lantern-court"] .holiday-scene');
    assert.equal(lanternScene.hasAttribute("data-holiday-layers"), true);
    assert.match(lanternScene.querySelector(".holiday-still").getAttribute("src"), /lantern-court\.png\?no-inline$/);
    assert.match(lanternScene.querySelector(".holiday-base").getAttribute("src"), /lantern-court-base\.png\?no-inline$/);
    assert.match(lanternScene.querySelector(".holiday-detail").getAttribute("src"), /lantern-court-detail\.png\?no-inline$/);
    assert.equal(lanternScene.querySelector("[hidden]"), null);

    for (const term of ["solar-chunfen", "solar-lichun", "solar-liqiu"]) {
      const scene = host.querySelector(`[data-fuyao-effect="${term}"] .solar-term-scene`);
      assert.equal(scene.hasAttribute("data-term-views"), true);
      assert.match(scene.querySelector(".term-still").getAttribute("src"), new RegExp(`${term}\\.png\\?no-inline$`));
      assert.match(scene.querySelector(".term-base").getAttribute("src"), new RegExp(`${term}-base\\.png\\?no-inline$`));
      assert.match(scene.querySelector(".term-detail").getAttribute("src"), new RegExp(`${term}-detail\\.png\\?no-inline$`));
      assert.equal(scene.querySelector("[hidden]"), null);
    }

    const fallbackScene = host.querySelector('[data-fuyao-effect="solar-dahan"] .solar-term-scene');
    assert.match(fallbackScene.querySelector(".term-base").getAttribute("src"), /#svgView\(viewBox\(360,0,360,155\)\)$/);
    assert.match(fallbackScene.querySelector(".term-detail").getAttribute("src"), /#svgView\(viewBox\(720,0,360,155\)\)$/);
    assert.equal(fallbackScene.querySelector("[hidden]"), null);

    const pond = mountDecoration(host, "summer-pond");
    const spring = mountDecoration(host, "spring-blossoms");
    const autumn = mountDecoration(host, "autumn-leaves");
    try {
      const pondRoot = host.querySelector('[data-fuyao-effect="summer-pond"]');
      assert.equal(pondRoot.querySelector("[hidden]"), null);
      assert.match(pondRoot.querySelector(".pond-still").getAttribute("src"), /summer-pond\.png\?no-inline$/);
      assert.match(pondRoot.querySelector(".pond-koi").getAttribute("src"), /summer-pond-koi\.png\?no-inline$/);
      assert.match(pondRoot.querySelector(".pond-frog-air").getAttribute("src"), /summer-pond-frog-air\.png\?no-inline$/);
      const springStage = host.querySelector('[data-fuyao-effect="spring-blossoms"] .spring-blossoms');
      assert.equal(springStage.getAttribute("data-season-atlas"), "png");
      assert.match(springStage.style.getPropertyValue("--season-atlas"), /spring-blossoms\.png\?no-inline/);
      const autumnStage = host.querySelector('[data-fuyao-effect="autumn-leaves"] .autumn-leaves');
      assert.equal(autumnStage.getAttribute("data-season-atlas"), "png");
      assert.match(autumnStage.style.getPropertyValue("--season-atlas"), /autumn-leaves\.png\?no-inline/);
    } finally {
      autumn.destroy();
      spring.destroy();
      pond.destroy();
    }
  } finally {
    customSvg.destroy();
    liqiu.destroy();
    lichun.destroy();
    chunfen.destroy();
    lantern.destroy();
    santa.destroy();
    dom.window.close();
  }
});
