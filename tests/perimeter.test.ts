import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";
import { parse } from "postcss";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const snow = read("../dist/snow.css");
const perimeter = read("../dist/perimeter.css");
const style = read("../dist/style.css");

type Rule = { selector: string; media: string; decls: Map<string, string> };

function rules(css: string): Rule[] {
  const out: Rule[] = [];
  parse(css).walkRules((rule: any) => {
    const media: string[] = [];
    for (let node = rule.parent; node; node = node.parent) {
      if (node.type === "atrule" && node.name === "media") media.unshift(node.params);
    }
    out.push({
      selector: rule.selector.replace(/\s+/g, " "),
      media: media.join(" & "),
      decls: new Map(rule.nodes.filter((child: any) => child.type === "decl")
        .map((child: any) => [child.prop, child.important ? `${child.value} !important` : child.value])),
    });
  });
  return out;
}

const layer = rules(style);
const selectors = (rule: Rule) => rule.selector.split(", ");
const only = (selector: string, media = "") => {
  const found = layer.filter(rule => rule.selector === selector && rule.media === media);
  assert.equal(found.length, 1, selector);
  return found[0];
};
const plate = (name: string) => layer.filter(rule => selectors(rule).includes(`.fuyao-perimeter-frame > ${name}`));
const sides = ".fuyao-perimeter-frame > .perimeter-left, .fuyao-perimeter-frame > .perimeter-right";
/** The last rule outside every media query that sets the property for the plate. */
const declaration = (name: string, prop: string) => {
  const values = plate(name).filter(rule => rule.media === "" && rule.decls.has(prop));
  assert.ok(values.length > 0, `${name} { ${prop} }`);
  return values.at(-1)!;
};

void test("周界台紧贴装饰图层下方，周界容器按 season、solar、festival 叠放，透明度与图层一致", () => {
  assert.equal(only(".fuyao-decoration").decls.get("z-index"), "40");
  const stage = only(".fuyao-perimeter-stage");
  assert.equal(stage.media, "");
  assert.equal(stage.decls.get("position"), "fixed");
  assert.equal(stage.decls.get("inset"), "0");
  assert.equal(stage.decls.get("pointer-events"), "none");
  // The stage is the one step below the layers; the host places their container above its own top layer.
  assert.equal(stage.decls.get("z-index"), "39");
  assert.equal(layer.some(rule => rule.selector.startsWith('.fuyao-perimeter-stage[')), false);
  assert.equal(only('.fuyao-perimeter-frame[data-frame-tier="season"]').decls.get("z-index"), "1");
  assert.equal(only('.fuyao-perimeter-frame[data-frame-tier="solar"]').decls.get("z-index"), "2");
  assert.equal(only('.fuyao-perimeter-frame[data-frame-tier="festival"]').decls.get("z-index"), "3");
  // Petals, snow, fireworks and corner scenes live in the layers, above every stage.
  assert.equal(only(".fuyao-decoration, .fuyao-perimeter-stage").decls.get("opacity"), ".60");
  assert.equal(only(".fuyao-decoration").decls.has("opacity"), false);
  const frame = only(".fuyao-perimeter-frame");
  assert.equal(frame.decls.get("position"), "absolute");
  assert.equal(frame.decls.get("inset"), "0");
  for (const prop of ["pointer-events", "user-select"]) assert.equal(frame.decls.get(prop), "none", prop);
});

void test("顶边与底边各由左右两半贴边：宽屏断点之下只显示左半并铺满整条边，两侧竖向居中并在窄屏收窄", () => {
  // Below the wide breakpoints one half spans the whole edge at its own proportions. Nothing caps its
  // height or centres it, so a tall plate never shrinks away from the ends of the edge.
  const spanning = (name: string) => {
    const rule = only(`.fuyao-perimeter-frame > ${name}`);
    assert.equal(rule.media, "");
    assert.equal(rule.decls.get("width"), "100%");
    assert.equal(rule.decls.get("height"), "auto");
    for (const prop of ["max-height", "max-width", "margin-inline", "mask-image"]) assert.equal(rule.decls.has(prop), false, `${name} { ${prop} }`);
    return rule;
  };
  const withheld = (name: string) => {
    const rule = only(`.fuyao-perimeter-frame > ${name}`);
    assert.equal(rule.media, "");
    assert.deepEqual([...rule.decls], [["display", "none"]]);
  };
  const top = spanning(".perimeter-top-left");
  assert.equal(top.decls.get("inset"), "0 0 auto 0");
  assert.equal(top.decls.get("object-position"), "top");
  assert.equal(top.decls.get("transform-origin"), "50% 0%");
  withheld(".perimeter-top-right");

  for (const side of ["left", "right"]) {
    const size = declaration(`.perimeter-${side}`, "max-width");
    assert.equal(size.decls.get("max-width"), "14vw");
    assert.equal(size.decls.get("height"), "clamp(200px, 52vh, 440px)");
    assert.equal(size.decls.get("width"), "auto");
    assert.match(size.decls.get("translate"), /^0 -50%$/);
  }
  assert.equal(only(sides).decls.get("inset"), "50% auto auto 0");
  assert.equal(only(".fuyao-perimeter-frame > .perimeter-left").decls.get("transform-origin"), "0% 50%");
  const right = only(".fuyao-perimeter-frame > .perimeter-right");
  assert.equal(right.decls.get("inset"), "50% 0 auto auto");
  assert.equal(right.decls.get("transform-origin"), "100% 50%");

  const bottom = spanning(".perimeter-bottom-left");
  assert.equal(bottom.decls.get("inset"), "auto 0 0 0");
  assert.equal(bottom.decls.get("object-position"), "bottom");
  assert.equal(bottom.decls.get("transform-origin"), "50% 100%");
  withheld(".perimeter-bottom-right");
  // The former centred single plates are gone.
  for (const name of [".perimeter-top", ".perimeter-bottom"]) assert.equal(plate(name).length, 0, name);

  // A plate keeps its proportions when its box is narrower or shorter than the picture.
  const image = only(".fuyao-perimeter-frame > img");
  assert.equal(image.decls.get("object-fit"), "contain");
  assert.equal(image.decls.get("position"), "absolute");
  for (const prop of ["pointer-events", "user-select"]) assert.equal(image.decls.get(prop), "none", prop);

  const narrow = layer.filter(rule => rule.media === "(max-width: 640px)");
  assert.ok(narrow.some(rule => rule.selector === sides &&
    rule.decls.get("max-width") === "12vw" && rule.decls.get("opacity") === ".72"));
  const overhang = only(".fuyao-perimeter-frame > .perimeter-bottom-left", "(max-width: 640px)");
  assert.equal(overhang.decls.get("inset-inline"), "-10%");
  assert.equal(overhang.decls.get("width"), "120%");
  assert.equal(overhang.decls.has("margin-inline"), false);

  // On a wide, short or panoramic display both halves show. Each keeps to its edge at the responsive
  // width of the pond banks and fades out towards the middle, so no end of the edge is cut off.
  const wide = "(min-width: 1280px), (min-width: 960px) and (min-aspect-ratio: 18/10)";
  const anchored = (name: string, inset: string, cap: string, towards: string) => {
    const rule = only(`.fuyao-perimeter-frame > ${name}`, wide);
    assert.equal(rule.decls.get("inset-inline"), inset);
    assert.equal(rule.decls.get("width"), `min(100%, 1280px, ${cap})`);
    assert.equal(rule.decls.get("height"), "auto");
    assert.equal(rule.decls.get("mask-image"), `linear-gradient(to ${towards}, black 40%, transparent 56%)`);
    for (const prop of ["margin-inline", "max-height"]) assert.equal(rule.decls.has(prop), false, `${name} { ${prop} }`);
  };
  anchored(".perimeter-bottom-left", "0 auto", "128vh", "right");
  anchored(".perimeter-bottom-right", "auto 0", "128vh", "left");
  anchored(".perimeter-top-left", "0 auto", "114vh", "right");
  anchored(".perimeter-top-right", "auto 0", "114vh", "left");
  // The right half, withheld below the breakpoints, joins its pair there.
  for (const name of [".perimeter-top-right", ".perimeter-bottom-right"]) {
    assert.equal(only(`.fuyao-perimeter-frame > ${name}`, wide).decls.get("display"), "block");
  }
  // The side strips never split or fade.
  for (const side of ["left", "right"]) {
    assert.equal(plate(`.perimeter-${side}`).some(rule => rule.media === wide), false, side);
  }
});

void test("微风动效只在允许动态时开启，各块时长与变形各自错开，同一横边的两半共用一条动效，暂停与减动覆盖周界", () => {
  const ruleWith = (name: string, prop: string) => {
    const [rule] = plate(name).filter(item => item.decls.has(prop));
    assert.match(rule.media, /prefers-reduced-motion:\s*no-preference/, name);
    return rule;
  };
  const moving = (name: string) => ruleWith(name, "animation").decls.get("animation");
  // Both halves of a horizontal plate share one rule, so they sway in phase and the picture they
  // share in the middle of the edge stays joined.
  assert.equal(ruleWith(".perimeter-top-left", "animation"), ruleWith(".perimeter-top-right", "animation"));
  assert.equal(ruleWith(".perimeter-bottom-left", "animation"), ruleWith(".perimeter-bottom-right", "animation"));
  assert.match(moving(".perimeter-top-left"), /^perimeter-sway 11s ease-in-out var\(--fuyao-frame-phase\) infinite$/);
  assert.match(moving(".perimeter-left"), /^perimeter-sway-side 9\.6s ease-in-out var\(--fuyao-frame-phase\) infinite$/);
  assert.match(moving(".perimeter-right"), /^perimeter-sway-side 10\.8s ease-in-out calc\(var\(--fuyao-frame-phase\) - 3\.7s\) infinite$/);
  assert.match(moving(".perimeter-bottom-left"), /^perimeter-breathe 12\.4s ease-in-out var\(--fuyao-frame-phase\) infinite$/);
  for (const rule of rules(perimeter)) {
    // Setting an animation or a transition is motion; switching it off for a reduced host is not.
    if (rule.decls.has("transition") || rule.decls.has("animation") && !rule.decls.get("animation")!.startsWith("none ")) {
      assert.match(rule.media, /prefers-reduced-motion:\s*no-preference/, rule.selector);
    }
  }
  const keyframes = (name: string) => {
    let frames = "";
    parse(perimeter).walkAtRules("keyframes", (atRule: any) => {
      if (atRule.params === name) atRule.walkDecls("transform", (decl: any) => { frames += `${decl.parent.selector.replace(/\s+/g, "")}:${decl.value};`; });
    });
    return frames;
  };
  assert.equal(keyframes("perimeter-sway"), "0%,100%:skewX(-.45deg) translateY(-2px);50%:skewX(.45deg) translateY(2px);");
  assert.equal(keyframes("perimeter-sway-side"), "0%,100%:rotate(-.9deg) translateY(-3px);50%:rotate(.9deg) translateY(3px);");
  assert.equal(keyframes("perimeter-breathe"), "0%,100%:skewX(-.4deg) scaleY(.995);50%:skewX(.4deg) scaleY(1.003);");

  const paused = layer.filter(rule => rule.decls.get("animation-play-state") === "paused !important");
  assert.ok(paused.some(rule => selectors(rule).join(" ").includes(".fuyao-perimeter-frame[data-paused] *") &&
    selectors(rule).join(" ").includes('html[data-motion-paused="true"] .fuyao-perimeter-frame *')));
  assert.equal(only(".fuyao-perimeter-frame[data-paused]").decls.get("visibility"), "hidden");
  assert.equal(only(".fuyao-perimeter-frame[data-reduced] *").decls.get("animation"), "none !important");
});

void test("同一祖先下出现节气或节日装饰时季节周界退居，节气与节日重合时节气周界淡化并错相", () => {
  const blend = (tier: string, host: string) => layer.find(rule =>
    rule.selector.startsWith(`:has(> :is(.fuyao-decoration, .fuyao-decoration-tier)${host}:not([hidden], [data-paused]))`) &&
    rule.selector.endsWith(` .fuyao-perimeter-frame[data-frame-tier="${tier}"]`));
  const season = blend("season", ':is([data-frame-tier="solar"], [data-frame-tier="festival"])');
  assert.ok(season);
  assert.equal(season.decls.get("opacity"), "var(--fuyao-season-opacity, .64)");
  assert.equal(season.decls.get("filter"), "saturate(var(--fuyao-season-saturation, .9))");
  // Only the frame recedes: the rule reaches no petal, snow or pond of the season.
  assert.deepEqual([...season.decls.keys()].sort(), ["filter", "opacity"]);

  const solar = blend("solar", '[data-frame-tier="festival"]');
  assert.ok(solar);
  assert.equal(solar.decls.get("opacity"), "var(--fuyao-solar-opacity, .72)");
  assert.notEqual(solar.decls.get("--fuyao-frame-phase"), "0s");
  assert.equal(only(".fuyao-perimeter-frame").decls.get("--fuyao-frame-phase"), "0s");

  const forced = layer.filter(rule => rule.media === "(forced-colors: active)");
  assert.ok(forced.some(rule => rule.selector === ".fuyao-decoration, .fuyao-perimeter-stage" && rule.decls.get("display") === "none"));
});

void test("并入 style.css 的周界样式与单独导出的是同一份，位于图层样式之后、各效果样式之前", () => {
  assert.ok(style.startsWith(read("../src/layer.css").trimEnd()));
  assert.ok(style.includes(snow.trimEnd()));
  assert.equal(style.split(perimeter.trimEnd()).length, 2);
  assert.ok(style.indexOf(perimeter.trimEnd()) > style.indexOf(snow.trimEnd()));
  assert.ok(style.indexOf(perimeter.trimEnd()) < style.indexOf('.fuyao-decoration[data-fuyao-effect="fireworks"]'));
});

void test("融合规则按宿主结构实际匹配：节气或节日装饰正在显示时季节周界才退居，节日显示时节气周界才淡化", () => {
  // One module container holds the layers and the stage of every effect, as the README asks hosts to do.
  const blend = layer.filter(rule => rule.selector.startsWith(":has(> :is(.fuyao-decoration, .fuyao-decoration-tier)")).map(rule => rule.selector);
  assert.equal(blend.length, 2);
  const [seasonRule, solarRule] = blend;
  const effect = (tier: string, state = "") => `<div class="fuyao-decoration" data-frame-tier="${tier}"${state}></div>`;
  const plates = (tier: string) => `<div class="fuyao-perimeter-stage"><div class="fuyao-perimeter-frame" data-frame-tier="${tier}"></div></div>`;
  const receded = (html: string, selector: string, tier: string) =>
    new JSDOM(`<main>${html}</main>`).window.document.querySelector(`.fuyao-perimeter-frame[data-frame-tier="${tier}"]`)!.matches(selector);
  assert.equal(receded(effect("season") + plates("season"), seasonRule, "season"), false);
  assert.equal(receded(effect("season") + effect("season") + plates("season"), seasonRule, "season"), false);
  assert.equal(receded(effect("season") + effect("festival") + plates("season"), seasonRule, "season"), true);
  assert.equal(receded(effect("solar") + effect("season") + plates("season"), seasonRule, "season"), true);
  assert.equal(receded(effect("solar") + plates("solar"), solarRule, "solar"), false);
  assert.equal(receded(effect("season") + effect("solar") + plates("solar"), solarRule, "solar"), false);
  assert.equal(receded(effect("festival") + effect("solar") + plates("solar"), solarRule, "solar"), true);
  // A decoration that is paused or hidden takes no part.
  for (const state of [" data-paused", " hidden"]) {
    assert.equal(receded(effect("season") + effect("festival", state) + plates("season"), seasonRule, "season"), false);
    assert.equal(receded(effect("season") + effect("solar", state) + plates("season"), seasonRule, "season"), false);
    assert.equal(receded(effect("festival", state) + effect("solar") + plates("solar"), solarRule, "solar"), false);
  }
});

void test("冬季与圣诞共享一层渐隐松枝纹理，全部暂停后隐藏，隔离帧可交给外层统一绘制", () => {
  const [pattern] = layer.filter(rule => rule.selector.endsWith("::before") && rule.decls.has("background"));
  const selector = pattern.selector.replace(/::before$/, "");
  const image = pattern.decls.get("background")!.match(/base64,([A-Za-z0-9+/=]+)/);
  assert.ok(image);
  assert.equal(Buffer.from(image[1], "base64").toString("utf8"),
    read("../packs/decoration.seasonal/assets/season/winter/snowfall-evergreen.svg"));
  assert.match(pattern.decls.get("mask-image")!, /transparent .*black 100%/);
  const { window } = new JSDOM('<main class="fuyao-perimeter-stage"><div data-frame-effect="snowfall"></div><div data-frame-effect="winter-village"></div></main>');
  const stage = window.document.querySelector("main")!;
  const [snow, village] = stage.children;
  assert.equal(window.document.querySelectorAll(selector).length, 1);
  snow.toggleAttribute("data-paused", true);
  assert.ok(stage.matches(selector));
  village.toggleAttribute("data-paused", true);
  assert.ok(!stage.matches(selector));
  snow.toggleAttribute("data-paused", false);
  assert.ok(stage.matches(selector));
  window.document.documentElement.setAttribute("data-no-winter-pattern", "");
  assert.ok(!stage.matches(selector));
  stage.className = "fuyao-winter-pattern";
  assert.ok(stage.matches(selector));
  snow.setAttribute("data-frame-effect", "spring-blossoms");
  assert.ok(!stage.matches(selector));
  window.close();
});

void test("三层同时命中才加深边饰的层次，节日可以是无边饰的前景效果", () => {
  const triple = layer.find(rule => rule.decls.has("--fuyao-solar-opacity"))!;
  assert.equal(triple.decls.get("--fuyao-season-opacity"), ".42");
  assert.equal(triple.decls.get("--fuyao-season-saturation"), ".8");
  assert.equal(triple.decls.get("--fuyao-solar-opacity"), ".62");
  const { window } = new JSDOM(`<main>
    <div class="fuyao-decoration" data-frame-tier="solar"></div>
    <template class="fuyao-decoration-tier" data-frame-tier="festival"></template>
    <div class="fuyao-perimeter-stage"><div class="fuyao-perimeter-frame" data-frame-tier="season"></div></div>
  </main>`);
  const stage = window.document.querySelector(".fuyao-perimeter-stage")!;
  assert.ok(stage.matches(triple.selector));
  for (const item of window.document.querySelectorAll("[data-frame-tier]")) {
    for (const state of ["hidden", "data-paused"]) {
      item.setAttribute(state, "");
      assert.ok(!stage.matches(triple.selector), item.outerHTML);
      item.removeAttribute(state);
    }
  }
  window.close();
});
