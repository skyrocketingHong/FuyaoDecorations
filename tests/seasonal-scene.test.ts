import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parse } from "postcss";
import { createSeasonalScene, type SeasonalEffect } from "../src/seasonal.ts";
import { effectDirectory } from "../tools/pack-layout.mjs";

class SceneNode {
  tag: string;
  className = "";
  src = "";
  alt?: string;
  draggable?: boolean;
  hidden = false;
  attributes = new Map<string, string>();
  children: SceneNode[] = [];
  properties = new Map<string, string>();
  classList = { add: (name: string) => { this.className += " " + name; } };
  style = {
    left: "", width: "", animationDuration: "", animationDelay: "",
    setProperty: (name: string, value: string) => { this.properties.set(name, value); },
  };
  constructor(tag: string) { this.tag = tag; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  append(...nodes: SceneNode[]) { this.children.push(...nodes); }
}

const fakeDocument = { createElement: (tag: string) => new SceneNode(tag) } as unknown as Document;
const atlas = "data:image/svg+xml;base64,dGVzdA==";
const build = (effect: SeasonalEffect) => createSeasonalScene(fakeDocument, effect, atlas) as unknown as SceneNode;
const sprite = (index: number, w: number, h: number) => index === 0 ? atlas : `${atlas}#svgView(viewBox(${index * w},0,${w},${h}))`;
const sheet = (effect: SeasonalEffect) => parse(readFileSync(
  new URL(`../packs/decoration.seasonal/assets/${effectDirectory(effect)}/${effect}.css`, import.meta.url), "utf8"));

for (const effect of ["spring-blossoms", "autumn-leaves"] as const) {
  void test(`${effect} 的四幅图在宽窄屏均出现，下落、横摆、翻面各自错相`, t => {
    let seed = 713;
    t.mock.method(Math, "random", () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    });
    const stage = build(effect);
    assert.equal(stage.attributes.get("aria-hidden"), "true");
    assert.equal(stage.className, `season-fall ${effect}`);
    assert.equal(stage.children.length, effect === "spring-blossoms" ? 32 : 28);
    const variants = Array.from({ length: 4 }, (_, i) => `var(--season-art-${i})`);
    for (let i = 0; i < variants.length; i++) {
      assert.equal(stage.properties.get(`--season-art-${i}`), `url("${sprite(i, 64, 64)}")`);
    }

    const narrow = stage.children.filter((_, index) => index % 2 === 0);
    assert.deepEqual(new Set(narrow.map(node => node.properties.get("--season-face"))), new Set(variants));
    const lanes = narrow.map(node => Number.parseFloat(node.style.left));
    assert.ok(Math.min(...lanes) < 10 && Math.max(...lanes) > 85);
    const phases = [new Set<number>(), new Set<number>(), new Set<number>()];
    for (const particle of stage.children) {
      const [sway] = particle.children;
      const [face] = sway.children;
      assert.equal(sway.className, "season-sway");
      assert.equal(face.className, "season-face");
      for (const [i, node] of [particle, sway, face].entries()) {
        const duration = Number.parseFloat(node.style.animationDuration);
        const delay = Number.parseFloat(node.style.animationDelay);
        assert.ok(duration > 0 && delay <= 0 && delay >= -duration);
        phases[i].add(Math.min(3, Math.floor(-delay / duration * 4)));
      }
    }
    for (const coverage of phases) assert.ok(coverage.size >= 3, "首帧的粒子应当分散在周期内");

    let narrowHidden = false, hiddenByDefault = false, shownForMotion = false;
    const paused = new Set<string>();
    const css = sheet(effect);
    css.walkRules(rule => {
      const context = rule.parent;
      const media = context?.type === "atrule" && context.name === "media" ? context.params : "";
      rule.walkDecls(decl => {
        if (decl.prop === "display" && rule.selector === `.${effect}`) {
          if (!media && decl.value === "none") hiddenByDefault = true;
          if (media.includes("prefers-reduced-motion: no-preference") && decl.value === "block") shownForMotion = true;
        }
        if (media.includes("max-width") && rule.selector.includes(".season-particle:nth-child(even)") &&
            decl.prop === "display" && decl.value === "none") narrowHidden = true;
        if (decl.prop === "animation") assert.match(media, /prefers-reduced-motion:\s*no-preference/);
        if (decl.prop === "animation-play-state" && decl.value === "paused" && rule.selector.includes("data-paused")) {
          for (const layer of ["season-particle", "season-sway", "season-face"]) {
            if (rule.selector.includes("." + layer)) paused.add(layer);
          }
        }
      });
    });
    assert.ok(hiddenByDefault && shownForMotion && narrowHidden);
    assert.equal(paused.size, 3);
  });
}

void test("夏季荷塘只含固定岸景图层，蛙、蜻蜓及水纹可独立运动", () => {
  const stage = build("summer-pond");
  assert.equal(stage.attributes.get("aria-hidden"), "true");
  assert.equal(stage.className, "season-pond");
  assert.deepEqual(stage.children.map(node => node.className), ["pond-bank pond-left", "pond-bank pond-right"]);
  const expected = new Map([
    ["pond-still", 0], ["pond-base", 1], ["pond-ripples", 4], ["pond-leaves", 2], ["pond-flowers", 3],
    ["pond-splash", 8], ["pond-splash-return", 8], ["pond-frog", 5], ["pond-frog-air", 9], ["pond-wings", 7], ["pond-dragonfly", 6],
  ]);
  for (const bank of stage.children) {
    const images = bank.children.flatMap(node => {
      if (node.tag === "img") return [node];
      assert.equal(node.className, "pond-flight");
      return node.children;
    });
    assert.deepEqual(images.map(node => node.className), [...expected.keys()]);
    for (const img of images) {
      assert.equal(img.tag, "img");
      assert.equal(img.src, sprite(expected.get(img.className)!, 1200, 150));
      assert.equal(img.alt, "");
      assert.equal(img.draggable, false);
      assert.equal(img.hidden, img.className !== "pond-still");
      assert.equal(img.children.length, 0);
    }
  }
});

const pngAtlas = "https://example.test/seasonal.png?no-inline";
const buildPng = (effect: SeasonalEffect, layers?: Record<string, string>) =>
  createSeasonalScene(fakeDocument, effect, pngAtlas, layers) as unknown as SceneNode;

for (const effect of ["spring-blossoms", "autumn-leaves"] as const) {
  void test(`${effect} 的八格工笔透明 PNG 在宽窄屏均覆盖全部分类`, t => {
    let seed = 919;
    t.mock.method(Math, "random", () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    });
    const stage = buildPng(effect);
    assert.equal(stage.attributes.get("data-season-atlas"), "png");
    assert.equal(stage.properties.get("--season-atlas"), `url("${pngAtlas}")`);
    assert.equal(stage.properties.get("--season-arts"), "8");
    assert.equal(stage.children.length, effect === "spring-blossoms" ? 36 : 32);
    const expectedPos = Array.from({ length: 8 }, (_, i) => `${(i * 100 / 7).toFixed(4)}% 50%`);
    const narrow = stage.children.filter((_, index) => index % 2 === 0);
    assert.deepEqual(new Set(narrow.map(node => node.properties.get("--season-pos"))), new Set(expectedPos));
    assert.ok(stage.children.some(node => node.className.includes("season-glide")));
  });
}

void test("夏季荷塘 PNG 分层模式包含游动锦鲤、荷叶、荷花、蛙、水花与蜻蜓独立图层", () => {
  const keys = ["base", "ripples", "koi", "leaves", "flowers", "splash", "frog", "frog-air", "wings", "dragonfly"];
  const layerUrls = Object.fromEntries(keys.map(k => [k, `https://example.test/summer-pond-${k}.png`]));
  const stage = buildPng("summer-pond", layerUrls);
  assert.equal(stage.className, "season-pond");
  assert.equal(stage.children.length, 2);
  for (const bank of stage.children) {
    const images = bank.children.flatMap(node => node.tag === "img" ? [node] : node.children);
    assert.deepEqual(images.map(n => n.className), [
      "pond-still", "pond-base", "pond-ripples", "pond-koi", "pond-leaves", "pond-flowers",
      "pond-splash", "pond-splash-return", "pond-frog", "pond-frog-air", "pond-wings", "pond-dragonfly",
    ]);
    assert.equal(images.find(n => n.className === "pond-still")?.src, pngAtlas);
    assert.equal(images.find(n => n.className === "pond-koi")?.src, layerUrls.koi);
    assert.equal(images.find(n => n.className === "pond-splash-return")?.src, layerUrls.splash);
  }
});

void test("荷塘减动时展示静态岸景，宽矮屏才启用第二岸，暂停涵盖蜻蜓飞行容器", () => {
  const css = sheet("summer-pond");
  const displays: { selector: string; media: string; value: string }[] = [];
  let allMotionPauses = false;
  css.walkRules(rule => {
    const parent = rule.parent;
    const media = parent?.type === "atrule" && parent.name === "media" ? parent.params : "";
    rule.walkDecls(decl => {
      if (decl.prop === "display") displays.push({ selector: rule.selector, media, value: decl.value });
      if (decl.prop === "animation") assert.match(media, /prefers-reduced-motion:\s*no-preference/);
      if (decl.prop === "animation-play-state" && decl.value === "paused" && rule.selector.includes("data-paused") &&
          rule.selector.includes("img") && rule.selector.includes(".pond-flight")) allMotionPauses = true;
    });
  });
  const visible = (part: string, value: string, when: RegExp) =>
    displays.some(rule => rule.selector.includes(part) && rule.value === value && when.test(rule.media));
  assert.ok(visible(".pond-still", "block", /^$/));
  assert.ok(visible(".pond-still", "none", /prefers-reduced-motion:\s*no-preference/));
  assert.ok(visible(".pond-right", "none", /^$/));
  assert.ok(visible(".pond-right", "block", /min-aspect-ratio/));
  assert.ok(allMotionPauses);
});
