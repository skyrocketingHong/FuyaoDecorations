import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";
import { mountDecoration, supportsReducedMotion } from "../dist/index.js";
import { decorationPacks, frameTier } from "../dist/catalog.js";
import { artworkFrameLayers, artworkLayers, artworkSceneLayers } from "../dist/pack-data.js";
import { allocateDecorationCorners, preferredDecorationCorner, shouldMirrorDecoration } from "../dist/placement.js";
import { effectDirectory } from "../tools/pack-layout.mjs";

const hostOf = (html = "<main></main>") => {
  const dom = new JSDOM(html, { pretendToBeVisual: true });
  return { dom, host: dom.window.document.querySelector("main") };
};
const frameOf = (host, effect) => host.querySelector(`.fuyao-perimeter-frame[data-frame-effect="${effect}"]`);
const platesOf = frame => [...frame.children].map(img => img.className);
// Side strips come first; each horizontal plate hangs twice, from the left edge and from the right.
const fourSides = ["perimeter-left", "perimeter-right", "perimeter-bottom-left", "perimeter-bottom-right", "perimeter-top-left", "perimeter-top-right"];
const withoutBottom = ["perimeter-left", "perimeter-right", "perimeter-top-left", "perimeter-top-right"];
const framesOf = host => [...host.querySelectorAll(".fuyao-perimeter-frame")].map(frame => frame.dataset.frameEffect);

test("unified catalog exposes seasonal and festival effects with all presets", () => {
  assert.deepEqual(decorationPacks.map(pack => pack.id), ["decoration.seasonal"]);
  const effects = decorationPacks[0].effects;
  assert.equal(new Set(effects.map(effect => effect.id)).size, 40);
  const presets = effects.flatMap(effect => effect.presets ?? []);
  assert.equal(presets.length, 48);
  assert.ok(presets.every(preset => preset.default !== false));
});

test("layers coexist and keep their nodes when paused or removed in any order", () => {
  const dom = new JSDOM('<main id="host"></main>', { pretendToBeVisual: true });
  const host = dom.window.document.querySelector("#host");
  const winter = mountDecoration(host, "snowfall");
  const summer = mountDecoration(host, "summer-pond");
  const autumn = mountDecoration(host, "autumn-leaves");
  const crystal = host.querySelector(".platform-snow-crystal");
  assert.ok(crystal);
  assert.equal(host.querySelectorAll(".fuyao-decoration").length, 3);
  // All three seasonal effects bring plates and share one stage, which leaves with the last of them.
  assert.deepEqual(framesOf(host), ["snowfall", "summer-pond", "autumn-leaves"]);
  assert.ok(host.querySelector('.pond-bank .pond-frog-air'));
  assert.equal(host.querySelectorAll('.autumn-leaves .season-particle').length, 32);
  winter.setPaused(true);
  assert.equal(host.querySelector(".platform-snow-crystal"), crystal);
  summer.destroy();
  assert.equal(host.children.length, 3);
  assert.deepEqual(framesOf(host), ["snowfall", "autumn-leaves"]);
  winter.setPaused(false);
  assert.equal(host.querySelector(".platform-snow-crystal"), crystal);
  autumn.destroy();
  assert.equal(host.children.length, 2);
  winter.destroy();
  assert.equal(host.children.length, 0);
  dom.window.close();
});

test("reduced motion keeps the pond and the plates while suppressing falling effects", () => {
  const dom = new JSDOM('<main></main>');
  const host = dom.window.document.querySelector("main");
  const pond = mountDecoration(host, "summer-pond", { reducedMotion: true });
  const snow = mountDecoration(host, "snowfall", { reducedMotion: true });
  assert.equal(supportsReducedMotion("memorial-day"), true);
  // Once an effect that is motion only ships plates, reduced motion still has something to show.
  assert.equal(supportsReducedMotion("snowfall"), true);
  assert.equal(supportsReducedMotion("autumn-leaves"), true);
  assert.equal(supportsReducedMotion("spring-blossoms"), true);
  assert.ok(host.querySelector(".pond-still"));
  assert.deepEqual(platesOf(frameOf(host, "summer-pond")), withoutBottom);
  // An effect that is motion only keeps its plates and leaves out its falling parts.
  for (const [id, layer, field] of [
    ["snowfall", '[data-fuyao-effect="snowfall"]', ".platform-snowfield"],
    ["spring-blossoms", '[data-fuyao-effect="spring-blossoms"]', ".spring-blossoms"],
  ]) {
    const effect = mountDecoration(host, id, { reducedMotion: true });
    const node = host.querySelector(layer);
    try {
      assert.equal(node.hidden, false);
      assert.equal(node.hasAttribute("data-reduced"), true);
      assert.equal(node.querySelector(field), null);
      assert.deepEqual(platesOf(frameOf(host, id)), fourSides);
      assert.equal(frameOf(host, id).hasAttribute("data-reduced"), true);
    } finally { effect.destroy(); }
  }
  snow.destroy();
  pond.destroy();
  dom.window.close();
});

test("perimeter plates register per effect, apart from the illustration and scene layers", () => {
  const assets = new URL("../packs/decoration.seasonal/assets/", import.meta.url);
  const plates = (id, expected) => {
    const layers = artworkFrameLayers(id);
    assert.deepEqual(layers && Object.keys(layers), expected);
    for (const [side, src] of Object.entries(layers)) {
      assert.match(src, new RegExp(`/assets/${effectDirectory(id)}/${id}-${side}\\.png\\?no-inline$`));
    }
  };
  plates("spring-blossoms", ["top", "left", "right", "bottom"]);
  plates("summer-pond", ["top", "left", "right"]);
  // The pond keeps its banks as the bottom of its frame; every other framed effect has all four sides.
  for (const id of ["snowfall", "autumn-leaves", "winter-village", "lantern-court", "solar-dongzhi", "solar-xiaohan", "solar-dahan",
    "solar-lichun", "solar-yushui", "solar-jingzhe"]) plates(id, ["top", "left", "right", "bottom"]);
  // The rest declare a tier but ship no plate yet.
  for (const id of ["solar-chunfen", "willow-rain", "fireworks", "unknown"]) {
    assert.equal(artworkFrameLayers(id), undefined, id);
  }
  // The side keys stay reserved: plates never turn a two-layer illustration or a scene into another kind of artwork.
  assert.deepEqual(Object.keys(artworkSceneLayers("summer-pond")).sort(),
    ["base", "dragonfly", "flowers", "frog", "frog-air", "koi", "leaves", "ripples", "splash", "wings"]);
  for (const { id } of decorationPacks[0].effects) {
    if (id !== "summer-pond") assert.equal(artworkSceneLayers(id), undefined, id);
    const directory = new URL(`${effectDirectory(id)}/`, assets);
    assert.deepEqual(Object.keys(artworkLayers(id) ?? {}),
      existsSync(new URL(`${id}-base.png`, directory)) && existsSync(new URL(`${id}-detail.png`, directory)) ? ["base", "detail"] : [], id);
  }
});

test("frames share one stage below the layers and keep the particles and pond of their effect", () => {
  const { dom, host } = hostOf();
  const spring = mountDecoration(host, "spring-blossoms");
  const pond = mountDecoration(host, "summer-pond");
  const autumn = mountDecoration(host, "autumn-leaves");
  try {
    // The stage arrives with the first effect that has plates and outlives the layer it came with.
    assert.deepEqual([...host.children].map(node => node.className),
      ["fuyao-decoration", "fuyao-perimeter-stage", "fuyao-decoration", "fuyao-decoration"]);
    const layers = [...host.querySelectorAll(".fuyao-decoration")];
    const stage = host.querySelector(".fuyao-perimeter-stage");
    assert.deepEqual(layers.map(layer => layer.dataset.fuyaoEffect), ["spring-blossoms", "summer-pond", "autumn-leaves"]);
    assert.equal(host.querySelectorAll("[data-fuyao-effect]").length, 3);
    assert.equal(stage.parentElement, host);
    assert.equal(stage.getAttribute("aria-hidden"), "true");
    assert.equal(stage.inert, true);
    assert.equal(stage.querySelector(".fuyao-decoration"), null);
    assert.equal(layers.some(layer => layer.contains(stage)), false);
    assert.deepEqual([...stage.children].map(frame => [frame.dataset.frameEffect, frame.dataset.frameTier]),
      [["spring-blossoms", "season"], ["summer-pond", "season"], ["autumn-leaves", "season"]]);
    assert.deepEqual(platesOf(frameOf(host, "autumn-leaves")), fourSides);

    const frame = frameOf(host, "spring-blossoms");
    assert.equal(frame.parentElement, stage);
    assert.equal(frame.className, "fuyao-perimeter-frame");
    assert.equal(frame.dataset.frameTier, "season");
    assert.equal(frame.getAttribute("aria-hidden"), "true");
    assert.equal(frame.inert, true);
    assert.deepEqual(platesOf(frame), fourSides);
    for (const img of frame.children) {
      assert.match(img.getAttribute("src"), new RegExp(`/assets/season/spring/spring-blossoms-(?:left|right|bottom|top)\\.png\\?no-inline$`));
      assert.equal(img.alt, "");
      assert.equal(img.decoding, "async");
      assert.equal(img.draggable, false);
    }
    // Both halves of a horizontal plate show the same picture, so the plate adds no second request.
    const srcOf = name => frame.querySelector(`.${name}`).getAttribute("src");
    assert.equal(srcOf("perimeter-top-left"), srcOf("perimeter-top-right"));
    assert.match(srcOf("perimeter-top-left"), /spring-blossoms-top\.png\?no-inline$/);
    assert.equal(srcOf("perimeter-bottom-left"), srcOf("perimeter-bottom-right"));
    assert.match(srcOf("perimeter-bottom-left"), /spring-blossoms-bottom\.png\?no-inline$/);
    assert.equal(new Set([...frame.children].map(img => img.getAttribute("src"))).size, 4);
    const blossom = layers[0].querySelector(".spring-blossoms");
    assert.equal(blossom.getAttribute("data-season-atlas"), "png");
    assert.equal(blossom.querySelectorAll(".season-particle").length, 36);
    assert.equal(frameOf(host, "summer-pond").dataset.frameTier, "season");
    assert.deepEqual(platesOf(frameOf(host, "summer-pond")), withoutBottom);
    // The pond keeps its own banks as the bottom of the frame: no plate repeats them.
    assert.equal(frameOf(host, "summer-pond").querySelector("[class*='perimeter-bottom']"), null);
    assert.match(frameOf(host, "summer-pond").querySelector(".perimeter-top-left").getAttribute("src"),
      /\/assets\/season\/summer\/summer-pond-top\.png\?no-inline$/);
    assert.equal(host.querySelector(".fuyao-perimeter-frame .pond-bank"), null);
    assert.equal(layers[1].querySelectorAll(".pond-bank img").length, 24);
    assert.ok(layers[1].querySelector(".pond-bank .pond-frog-air"));
    assert.equal(layers[2].querySelectorAll(".season-particle").length, 32);
  } finally {
    autumn.destroy();
    pond.destroy();
    spring.destroy();
  }
  assert.equal(host.children.length, 0);
  dom.window.close();
});

test("effects mounted into separate containers get a stage each", () => {
  const { dom, host } = hostOf('<main><div class="effect"></div><div class="effect"></div></main>');
  const [springHost, pondHost] = host.querySelectorAll(".effect");
  const spring = mountDecoration(springHost, "spring-blossoms");
  const pond = mountDecoration(pondHost, "summer-pond");
  try {
    for (const effect of [springHost, pondHost]) {
      assert.deepEqual([...effect.children].map(node => node.className), ["fuyao-decoration", "fuyao-perimeter-stage"]);
    }
    assert.equal(frameOf(springHost, "spring-blossoms").closest(".effect"), springHost);
    assert.equal(frameOf(pondHost, "summer-pond").closest(".effect"), pondHost);
    assert.equal(frameOf(springHost, "summer-pond"), null);
    assert.equal([...host.children].some(node => node.matches(".fuyao-perimeter-stage, .fuyao-decoration")), false);
  } finally {
    pond.destroy();
    spring.destroy();
  }
  assert.deepEqual([...host.children].map(node => node.childElementCount), [0, 0]);
  dom.window.close();
});

test("a frame follows the pause state of its own effect, and the stage leaves with the last frame", () => {
  const { dom, host } = hostOf();
  const spring = mountDecoration(host, "spring-blossoms");
  const pond = mountDecoration(host, "summer-pond");
  // An effect that ships no plate; the lanterns beside it now do.
  const willow = mountDecoration(host, "willow-rain", { reducedMotion: true });
  const frame = frameOf(host, "spring-blossoms");
  const pondFrame = frameOf(host, "summer-pond");
  const stage = frame.parentElement;
  try {
    assert.equal(host.querySelectorAll(".fuyao-perimeter-stage").length, 1);
    assert.equal(pondFrame.parentElement, stage);
    assert.equal(frame.hasAttribute("data-paused"), false);
    spring.setPaused(true);
    assert.equal(host.querySelector('[data-fuyao-effect="spring-blossoms"]').hasAttribute("data-paused"), true);
    assert.equal(frame.hasAttribute("data-paused"), true);
    assert.equal(pondFrame.hasAttribute("data-paused"), false);

    spring.setPaused(false);
    assert.equal(frame.hasAttribute("data-paused"), false);
    // An effect without plates adds nothing to the stage.
    assert.deepEqual([...stage.children], [frame, pondFrame]);

    spring.destroy();
    assert.equal(host.contains(frame), false);
    assert.equal(host.querySelector(".fuyao-perimeter-stage"), stage);
    assert.deepEqual([...stage.children], [pondFrame]);
    pond.destroy();
    assert.equal(host.querySelector(".fuyao-perimeter-stage"), null);
    willow.destroy();
  } finally {
    dom.window.close();
  }
  assert.equal(host.children.length, 0);
});

test("a motion change re-renders the scene and keeps the frame of an effect that is motion only", () => {
  const { dom, host } = hostOf();
  const { window } = dom;
  const reduced = Object.assign(new window.EventTarget(), { matches: false });
  window.matchMedia = query => query.includes("forced-colors")
    ? Object.assign(new window.EventTarget(), { matches: false }) : reduced;
  const spring = mountDecoration(host, "spring-blossoms");
  const autumn = mountDecoration(host, "autumn-leaves");
  const layer = host.querySelector('[data-fuyao-effect="spring-blossoms"]');
  const fallLayer = host.querySelector('[data-fuyao-effect="autumn-leaves"]');
  const frame = frameOf(host, "spring-blossoms");
  const fallFrame = frameOf(host, "autumn-leaves");
  try {
    assert.equal(layer.querySelectorAll(".season-particle").length, 36);
    assert.equal(frame.hasAttribute("data-reduced"), false);
    assert.equal(fallLayer.querySelectorAll(".season-particle").length, 32);

    reduced.matches = true;
    reduced.dispatchEvent(new window.Event("change"));
    assert.equal(layer.hidden, false);
    assert.equal(layer.querySelector(".spring-blossoms"), null);
    assert.equal(frameOf(host, "spring-blossoms"), frame);
    assert.equal(frame.hasAttribute("data-reduced"), true);
    assert.deepEqual(platesOf(frame), fourSides);
    // The falling leaves go the way of the petals: the layer stays for its frame, and the frame is the same node.
    assert.equal(fallLayer.hidden, false);
    assert.equal(fallLayer.hasAttribute("data-reduced"), true);
    assert.equal(fallLayer.querySelector(".autumn-leaves"), null);
    assert.equal(frameOf(host, "autumn-leaves"), fallFrame);
    assert.equal(fallFrame.hasAttribute("data-reduced"), true);

    reduced.matches = false;
    reduced.dispatchEvent(new window.Event("change"));
    assert.equal(layer.querySelectorAll(".season-particle").length, 36);
    assert.equal(frameOf(host, "spring-blossoms"), frame);
    assert.equal(frame.hasAttribute("data-reduced"), false);
    assert.equal(fallLayer.hidden, false);
    assert.equal(fallLayer.hasAttribute("data-reduced"), false);
    assert.equal(fallLayer.querySelectorAll(".season-particle").length, 32);
    assert.equal(frameOf(host, "autumn-leaves"), fallFrame);
  } finally {
    autumn.destroy();
    spring.destroy();
    window.close();
  }
});

test("custom artwork brings no plates, and every decoration declares its frame tier", () => {
  const { dom, host } = hostOf();
  const custom = mountDecoration(host, "spring-blossoms", { assetUrl: "https://example.test/spring.svg" });
  const handles = ["snowfall", "summer-pond", "solar-dongzhi", "willow-rain", "fireworks"]
    .map(id => mountDecoration(host, id, { reducedMotion: true }));
  try {
    assert.equal(frameOf(host, "spring-blossoms"), null);
    // Snowfall, the pond and the winter solstice bring their plates; the willows and the fireworks bring none.
    assert.deepEqual([...host.querySelectorAll(".fuyao-perimeter-frame")].map(frame => [frame.dataset.frameEffect, platesOf(frame)]),
      [["snowfall", fourSides], ["summer-pond", withoutBottom], ["solar-dongzhi", fourSides]]);
    assert.equal(host.querySelectorAll(".fuyao-perimeter-frame > img").length, 16);
    for (const id of ["snowfall", "spring-blossoms", "summer-pond", "autumn-leaves"]) assert.equal(frameTier(id), "season", id);
    for (const id of ["solar-dongzhi", "solar-lichun"]) assert.equal(frameTier(id), "solar", id);
    for (const id of ["willow-rain", "winter-village", "fireworks", "santa-flight", "memorial-day"]) assert.equal(frameTier(id), "festival", id);
    assert.deepEqual(["snowfall", "summer-pond", "solar-dongzhi", "willow-rain", "fireworks"]
      .map(id => host.querySelector(`[data-fuyao-effect="${id}"]`).dataset.frameTier),
      ["season", "season", "solar", "festival", "festival"]);
  } finally {
    for (const handle of handles.reverse()) handle.destroy();
    custom.destroy();
  }
  assert.equal(host.children.length, 0);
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
  const layerOf = id => host.querySelector(`[data-fuyao-effect="${id}"]`);
  const [flight, spring, dragon] = ["santa-flight", "solar-lichun", "dragon-regatta"].map(layerOf);
  try {
    assert.equal(flight.hidden, true);
    assert.equal(flight.dataset.decorationCorner, undefined);
    assert.equal(spring.hidden, false);
    assert.equal(dragon.hidden, false);
    assert.equal(spring.dataset.decorationCorner, "bottom-right");
    assert.equal(dragon.dataset.decorationCorner, "bottom-left");
    // The frame of the term stays with its layer under reduced motion, in a stage of the host.
    assert.deepEqual(framesOf(host), ["solar-lichun"]);
    assert.equal(frameOf(host, "solar-lichun").parentElement.parentElement, host);

    forced.matches = true;
    forced.dispatchEvent(new window.Event("change"));
    // Forced colours hide every layer, and the frame leaves with them.
    assert.ok([...host.querySelectorAll(".fuyao-decoration")].every(layer => layer.hidden));
    assert.equal(host.querySelector(".fuyao-perimeter-stage"), null);

    forced.matches = false;
    forced.dispatchEvent(new window.Event("change"));
    assert.equal(flight.hidden, true);
    assert.equal(spring.hidden, false);
    assert.equal(dragon.hidden, false);
    assert.equal(spring.dataset.decorationCorner, "bottom-right");
    assert.equal(dragon.dataset.decorationCorner, "bottom-left");
    assert.deepEqual(framesOf(host), ["solar-lichun"]);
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

test("backgroundHost separates artwork from motion without breaking the shared corner and pause state", () => {
  const { dom, host } = hostOf("<aside></aside><main></main>");
  const backgroundHost = dom.window.document.querySelector("aside");
  const options = { backgroundHost };
  const snow = mountDecoration(host, "snowfall", options);
  const pond = mountDecoration(host, "summer-pond", options);
  const winter = mountDecoration(host, "winter-village", options);
  const santa = mountDecoration(host, "santa-flight", options);
  const fireworks = mountDecoration(host, "fireworks", { ...options, reducedMotion: true });
  try {
    assert.ok(host.querySelector(".platform-snow-crystal"));
    assert.ok(host.querySelector(".santa-flight"));
    assert.ok(host.querySelector('[data-fuyao-effect="fireworks"][data-decoration-corner="top-right"]'));
    assert.equal(host.querySelector(".fuyao-perimeter-stage, .pond-bank"), null);
    assert.ok(backgroundHost.querySelector(".pond-bank"));
    assert.ok(backgroundHost.querySelector('[data-decoration-corner="bottom-right"] .holiday-scene'));
    assert.deepEqual(framesOf(backgroundHost), ["snowfall", "summer-pond", "winter-village"]);
    assert.equal(backgroundHost.querySelector(".platform-snowfield, .santa-flight"), null);
    snow.setPaused(true);
    assert.ok(host.querySelector('[data-fuyao-effect="snowfall"][data-paused]'));
    assert.equal(frameOf(backgroundHost, "snowfall").hasAttribute("data-paused"), true);
    assert.equal(frameOf(backgroundHost, "summer-pond").hasAttribute("data-paused"), false);
    const otherDoc = host.ownerDocument.implementation.createHTMLDocument();
    assert.throws(() => mountDecoration(host, "snowfall", { backgroundHost: otherDoc.body }), /share a document/);
    assert.equal(otherDoc.body.childElementCount, 0);
  } finally {
    for (const handle of [snow, winter, pond, santa, fireworks]) handle.destroy();
    dom.window.close();
  }
  assert.equal(backgroundHost.childElementCount + host.childElementCount, 0);
});

test("independent hosts pause all other layers and frames until the last active memorial leaves", () => {
  const { dom, host } = hostOf("<aside></aside><main></main>");
  const backgroundHost = dom.window.document.querySelector("aside");
  const snow = mountDecoration(host, "snowfall", { backgroundHost });
  const crystal = host.querySelector(".platform-snow-crystal");
  const first = mountDecoration(host, "memorial-day", { backgroundHost });
  const second = mountDecoration(backgroundHost, "memorial-day");
  const scene = mountDecoration(host, "winter-village", { backgroundHost });
  try {
    const paused = () => [...dom.window.document.querySelectorAll(
      ".fuyao-decoration:not([data-fuyao-effect='memorial-day']), .fuyao-perimeter-frame"
    )].filter(node => node.hasAttribute("data-paused")).length;
    assert.equal(paused(), 4);
    assert.equal(host.querySelector(".platform-snowfield").hasAttribute("data-snow-paused"), true);
    first.setPaused(true);
    assert.equal(paused(), 4);
    scene.setPaused(true);
    second.destroy();
    assert.equal(paused(), 2);
    assert.equal(host.querySelector(".platform-snow-crystal"), crystal);
    scene.setPaused(false);
    assert.equal(paused(), 0);
    first.setPaused(false);
    assert.equal(paused(), 4);
    first.destroy();
    assert.equal(paused(), 0);
  } finally {
    for (const handle of [first, second, snow, scene]) handle.destroy();
    dom.window.close();
  }
});
