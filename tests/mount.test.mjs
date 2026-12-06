import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { mountDecoration, supportsReducedMotion } from "../dist/index.js";
import { decorationPacks } from "../dist/catalog.js";

test("catalog preserves provider order and all built-in preset counts", () => {
  const effects = decorationPacks.flatMap(pack => pack.effects);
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
  assert.equal(host.querySelectorAll('.autumn-leaves .season-particle').length, 28);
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
