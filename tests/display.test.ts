import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";
import { parse } from "postcss";
import { normalizeManualDecorationItems, selectDisplayEffects } from "../dist/display.js";
import { mountDecoration, mountDecorationStage } from "../dist/index.js";
import { normalizeDecorationSchedule, selectDecorationRules } from "../dist/schedule.js";
import { decorationPacks } from "../dist/catalog.js";
import { Temporal } from "../dist/calendar.js";

const now = Temporal.PlainDateTime.from("2026-12-25T10:00:00");
const rules = [
  { id: "r-snow", effect: "snowfall", enabled: true, schedule: { mode: "always" } as const },
  { id: "r-summer", effect: "summer-pond", enabled: true, schedule: { mode: "period", period: "summer" } as const },
  { id: "r-village", effect: "winter-village", enabled: true, schedule: { mode: "daily", start: "08:00", end: "12:00" } as const },
  { id: "r-disabled", effect: "fireworks", enabled: false, schedule: { mode: "always" } as const },
  {
    id: "r-range", effect: "lantern-court", enabled: true, schedule: { mode: "always" } as const,
    dateRange: { start: "2026-12-30", end: "2027-01-02" },
  },
];
const available = new Set([
  "snowfall", "summer-pond", "winter-village", "fireworks", "lantern-court",
  "autumn-leaves", "solar-dongzhi", "spring-blossoms", "solar-lichun", "dragon-regatta", "harbour-shift",
  "solar-lidong", "solar-xiaohan",
]);

const domPage = (html = "<main></main>") => {
  const dom = new JSDOM(html, { pretendToBeVisual: true });
  const host = dom.window.document.querySelector("main")!;
  return { dom, host };
};
const layerIds = (host: HTMLElement) =>
  Array.from(host.children).filter(node => node.classList.contains("fuyao-decoration"))
    .map(node => (node as HTMLElement).dataset.fuyaoEffect);
const frameIds = (host: HTMLElement) =>
  Array.from(host.querySelectorAll(".fuyao-perimeter-frame")).map(node => (node as HTMLElement).dataset.frameEffect);
const frameOf = (host: HTMLElement, id: string) =>
  host.querySelector(`.fuyao-perimeter-frame[data-frame-effect="${id}"]`);
const layerOf = (host: HTMLElement, id: string) =>
  host.querySelector(`.fuyao-decoration[data-fuyao-effect="${id}"]`) as HTMLElement | null;

void test("normalizeManualDecorationItems 校验格式、去重保留首项并默认启用，不过滤目录外效果", () => {
  for (const bad of [undefined, null, "snowfall", 42, {}]) assert.deepEqual(normalizeManualDecorationItems(bad), []);
  const normalized = normalizeManualDecorationItems([
    { id: "m1", effect: "snowfall" },
    { id: "m2", effect: "winter-village", enabled: false },
    { id: "m3", effect: "pack-absent-effect" },
    { id: "m1", effect: "summer-pond" },
    { id: "m4", effect: "snowfall" },
    { id: "", effect: "summer-pond" },
    { id: "has space", effect: "summer-pond" },
    { id: "中文字符", effect: "summer-pond" },
    { id: "a".repeat(81), effect: "summer-pond" },
    { id: 123, effect: "summer-pond" },
    { id: "m5", effect: "Snowfall" },
    { id: "m6", effect: "snowfall!" },
    { id: "m7", effect: "_snow" },
    { id: "m8", effect: "a".repeat(65) },
    { id: "m9" },
    null,
    "snowfall",
    7,
  ]);
  assert.deepEqual(normalized, [
    { id: "m1", effect: "snowfall", enabled: true },
    { id: "m2", effect: "winter-village", enabled: false },
    { id: "m3", effect: "pack-absent-effect", enabled: true },
  ]);
});

void test("排班与普通展示开关各自独立：关闭即无对应来源效果，缺省保持排班开启、普通展示关闭", () => {
  const manualItems = [
    { id: "m1", effect: "autumn-leaves" },
    { id: "m2", effect: "snowfall" },
  ];
  const scheduledOnly = selectDecorationRules(rules, available, now).map(rule => rule.effect);
  assert.deepEqual(scheduledOnly, ["snowfall", "winter-village"]);
  assert.deepEqual(selectDisplayEffects({ rules, manualItems }, available, now), scheduledOnly);
  assert.deepEqual(selectDisplayEffects({ rules, manualItems, manualEnabled: false, scheduleEnabled: true }, available, now), scheduledOnly);
  assert.deepEqual(
    selectDisplayEffects({ rules, manualItems, scheduleEnabled: false, manualEnabled: true }, available, now),
    ["autumn-leaves", "snowfall"],
  );
  assert.deepEqual(selectDisplayEffects({ rules, manualItems, scheduleEnabled: false, manualEnabled: false }, available, now), []);
});

void test("共存时按手动优先级合并、跨来源去重，并服从可用集合、单条开关与优先级调整", () => {
  const manualItems = [
    { id: "m1", effect: "winter-village" },
    { id: "m2", effect: "autumn-leaves" },
    { id: "m3", effect: "solar-dongzhi" },
    { id: "m4", effect: "spring-blossoms", enabled: false },
  ];
  const base = { rules, manualItems, scheduleEnabled: true, manualEnabled: true };
  assert.deepEqual(selectDisplayEffects(base, available, now), [
    "winter-village", "autumn-leaves", "solar-dongzhi", "snowfall",
  ]);
  const reordered = { ...base, manualItems: [manualItems[2], manualItems[0], manualItems[1], manualItems[3]] };
  assert.deepEqual(selectDisplayEffects(reordered, available, now), [
    "solar-dongzhi", "winter-village", "autumn-leaves", "snowfall",
  ]);
  // availableEffects (e.g. static effects under reduced motion) filters both sources; unknown normalized effects drop out here.
  const staticOnly = new Set(["summer-pond", "snowfall"]);
  assert.deepEqual(
    selectDisplayEffects({
      manualEnabled: true,
      manualItems: [
        { id: "m1", effect: "pack-absent-effect" },
        { id: "m2", effect: "summer-pond" },
        { id: "m3", effect: "snowfall" },
      ],
    }, staticOnly, now),
    ["summer-pond", "snowfall"],
  );
  assert.deepEqual(selectDisplayEffects({ rules }, staticOnly, now), ["snowfall"]);
});

void test("排班与普通展示挂入同一容器，共享一个周界舞台且跨来源触发层级融合选择器", () => {
  const { dom, host } = domPage();
  const style = readFileSync(new URL("../dist/style.css", import.meta.url), "utf8");
  const blendSelectors: string[] = [];
  parse(style).walkRules(rule => {
    if (rule.selector.startsWith(":has(> :is(.fuyao-decoration, .fuyao-decoration-tier)")) blendSelectors.push(rule.selector);
  });
  assert.equal(blendSelectors.length, 2);
  try {
    const merged = selectDisplayEffects({
      rules: [{ id: "r1", effect: "snowfall", enabled: true, schedule: { mode: "always" } }],
      scheduleEnabled: true,
      manualEnabled: true,
      manualItems: [{ id: "m1", effect: "solar-dongzhi" }, { id: "m2", effect: "winter-village" }],
    }, available, now);
    assert.deepEqual(merged, ["solar-dongzhi", "winter-village", "snowfall"]);
    const stage = mountDecorationStage(host, { effects: merged });
    try {
      assert.deepEqual(layerIds(host), ["solar-dongzhi", "winter-village", "snowfall"]);
      assert.equal(host.querySelectorAll(":scope > .fuyao-perimeter-stage").length, 1);
      assert.equal(host.querySelectorAll(".fuyao-perimeter-stage").length, 1);
      assert.deepEqual(frameIds(host), ["solar-dongzhi", "winter-village", "snowfall"]);
      const seasonFrame = frameOf(host, "snowfall")!;
      const solarFrame = frameOf(host, "solar-dongzhi")!;
      assert.ok(seasonFrame.matches(blendSelectors[0]), "season frame recedes behind manual solar/festival layers");
      assert.ok(solarFrame.matches(blendSelectors[1]), "solar frame softens behind manual festival layer");
      // Stage sits after all decoration layers.
      const children = Array.from(host.children);
      assert.equal(children.indexOf(host.querySelector(".fuyao-perimeter-stage")!), children.length - 1);
    } finally {
      stage.destroy();
    }
    assert.equal(host.children.length, 0);
  } finally {
    dom.window.close();
  }
});

void test("优先级重排与增删保留存活效果的节点与句柄，图层与同层级周界顺序同步更新", () => {
  const { dom, host } = domPage();
  const stage = mountDecorationStage(host, { effects: ["spring-blossoms", "summer-pond", "autumn-leaves"] });
  try {
    const springLayer = layerOf(host, "spring-blossoms")!;
    const pondLayer = layerOf(host, "summer-pond")!;
    const autumnLayer = layerOf(host, "autumn-leaves")!;
    const petal = springLayer.querySelector(".season-particle");
    const autumnFrame = frameOf(host, "autumn-leaves")!;
    const springFrame = frameOf(host, "spring-blossoms")!;

    stage.update({ effects: ["autumn-leaves", "spring-blossoms", "autumn-leaves", "unknown-effect-id"] });
    assert.deepEqual(layerIds(host), ["autumn-leaves", "spring-blossoms"]);
    assert.deepEqual(frameIds(host), ["autumn-leaves", "spring-blossoms"]);
    assert.equal(layerOf(host, "autumn-leaves"), autumnLayer);
    assert.equal(layerOf(host, "spring-blossoms"), springLayer);
    assert.equal(springLayer.querySelector(".season-particle"), petal);
    assert.equal(frameOf(host, "autumn-leaves"), autumnFrame);
    assert.equal(frameOf(host, "spring-blossoms"), springFrame);
    assert.equal(layerOf(host, "summer-pond"), null);
    assert.equal(frameOf(host, "summer-pond"), null);
    assert.equal(pondLayer.isConnected, false);
  } finally {
    stage.destroy();
  }
  assert.equal(host.children.length, 0);
  dom.window.close();
});

void test("双来源开关切换与手动列表增删不重挂载仍在展示的效果", () => {
  const { dom, host } = domPage();
  const stage = mountDecorationStage(host);
  const manualItems = [{ id: "m1", effect: "summer-pond" }, { id: "m2", effect: "snowfall" }];
  const sync = (state: { scheduleEnabled: boolean; manualEnabled: boolean; manualItems?: typeof manualItems }) => {
    const effects = selectDisplayEffects({ rules, ...state }, available, now);
    stage.update({ effects });
    return effects;
  };
  try {
    assert.deepEqual(sync({ scheduleEnabled: true, manualEnabled: false, manualItems }), ["snowfall", "winter-village"]);
    const snowLayer = layerOf(host, "snowfall")!;
    const snowCrystal = snowLayer.querySelector(".platform-snow-crystal");
    assert.ok(snowCrystal);

    // Turn manual on: overlapping snowfall keeps its exact DOM subtree, summer-pond joins in first position.
    assert.deepEqual(sync({ scheduleEnabled: true, manualEnabled: true, manualItems }), ["summer-pond", "snowfall", "winter-village"]);
    assert.deepEqual(layerIds(host), ["summer-pond", "snowfall", "winter-village"]);
    assert.equal(layerOf(host, "snowfall"), snowLayer);
    assert.equal(snowLayer.querySelector(".platform-snow-crystal"), snowCrystal);

    // Turn schedule off: schedule-only winter-village leaves, manual snowfall and pond stay untouched.
    assert.deepEqual(sync({ scheduleEnabled: false, manualEnabled: true, manualItems }), ["summer-pond", "snowfall"]);
    assert.deepEqual(layerIds(host), ["summer-pond", "snowfall"]);
    assert.equal(frameOf(host, "winter-village"), null);
    assert.equal(layerOf(host, "snowfall"), snowLayer);
    assert.equal(snowLayer.querySelector(".platform-snow-crystal"), snowCrystal);

    // Add to the front of manual priority, then delete pond.
    const added = [{ id: "m0", effect: "autumn-leaves" }, ...manualItems];
    assert.deepEqual(sync({ scheduleEnabled: false, manualEnabled: true, manualItems: added }), ["autumn-leaves", "summer-pond", "snowfall"]);
    assert.deepEqual(layerIds(host), ["autumn-leaves", "summer-pond", "snowfall"]);
    assert.equal(layerOf(host, "snowfall"), snowLayer);
    const remaining = manualItems.slice(1);
    assert.deepEqual(sync({ scheduleEnabled: false, manualEnabled: true, manualItems: remaining }), ["snowfall"]);
    assert.deepEqual(layerIds(host), ["snowfall"]);
    assert.equal(layerOf(host, "snowfall"), snowLayer);

    // Both switches off clears everything including the shared perimeter stage.
    assert.deepEqual(sync({ scheduleEnabled: false, manualEnabled: false, manualItems }), []);
    assert.deepEqual(sync({ scheduleEnabled: false, manualEnabled: false, manualItems: [] }), []);
    assert.equal(host.children.length, 0);
    assert.equal(host.querySelector(".fuyao-perimeter-stage"), null);
  } finally {
    stage.destroy();
    dom.window.close();
  }
});

void test("手动优先级靠前的等待项优先获得空出的角落，已就位的角落分配保持不变", () => {
  const { dom, host } = domPage();
  const initial = ["solar-lichun", "dragon-regatta", "winter-village", "harbour-shift", "solar-lidong", "solar-xiaohan"];
  const stage = mountDecorationStage(host, { effects: initial });
  try {
    assert.deepEqual(initial.map(id => layerOf(host, id)!.dataset.decorationCorner), [
      "bottom-right", "bottom-left", "top-right", "top-left", undefined, undefined,
    ]);
    assert.equal(layerOf(host, "solar-lidong")!.hasAttribute("data-paused"), true);
    assert.equal(layerOf(host, "solar-xiaohan")!.hasAttribute("data-paused"), true);

    // Re-rank while both are waiting: xiaohan moves ahead of lidong without touching settled corners.
    stage.update({ effects: ["solar-xiaohan", "solar-lichun", "dragon-regatta", "winter-village", "harbour-shift", "solar-lidong"] });
    assert.deepEqual(["solar-lichun", "dragon-regatta", "winter-village", "harbour-shift"].map(id => layerOf(host, id)!.dataset.decorationCorner), [
      "bottom-right", "bottom-left", "top-right", "top-left",
    ]);
    assert.equal(layerOf(host, "solar-xiaohan")!.hasAttribute("data-paused"), true);

    // Free bottom-right: the higher-priority waiting item (xiaohan) claims it ahead of lidong.
    stage.update({ effects: ["solar-xiaohan", "dragon-regatta", "winter-village", "harbour-shift", "solar-lidong"] });
    assert.equal(layerOf(host, "solar-xiaohan")!.dataset.decorationCorner, "bottom-right");
    assert.equal(layerOf(host, "solar-xiaohan")!.hasAttribute("data-paused"), false);
    assert.equal(layerOf(host, "solar-lidong")!.hasAttribute("data-paused"), true);
    assert.deepEqual(["dragon-regatta", "winter-village", "harbour-shift"].map(id => layerOf(host, id)!.dataset.decorationCorner), [
      "bottom-left", "top-right", "top-left",
    ]);
  } finally {
    stage.destroy();
    dom.window.close();
  }
});

void test("mountDecoration 的 priority/setPriority 保持既有分配，舞台暂停与减动状态同步到图层和周界", () => {
  const { dom, host } = domPage();
  try {
    const first = mountDecoration(host, "solar-lichun", { priority: 10 });
    const second = mountDecoration(host, "dragon-regatta", { priority: 0 });
    assert.equal(layerOf(host, "solar-lichun")!.dataset.decorationCorner, "bottom-right");
    assert.equal(layerOf(host, "dragon-regatta")!.dataset.decorationCorner, "bottom-left");
    first.setPriority?.(0);
    second.setPriority?.(10);
    assert.equal(layerOf(host, "solar-lichun")!.dataset.decorationCorner, "bottom-right");
    assert.equal(layerOf(host, "dragon-regatta")!.dataset.decorationCorner, "bottom-left");
    first.destroy();
    second.destroy();
    assert.equal(host.children.length, 0);

    const stage = mountDecorationStage(host, { effects: ["snowfall", "summer-pond"] });
    const snowLayer = layerOf(host, "snowfall")!;
    stage.update({ effects: ["snowfall", "summer-pond"], paused: true });
    assert.ok(layerOf(host, "snowfall")!.hasAttribute("data-paused"));
    assert.ok(frameOf(host, "snowfall")!.hasAttribute("data-paused"));
    stage.update({ effects: ["snowfall"], paused: false, reducedMotion: true });
    const reducedSnow = layerOf(host, "snowfall")!;
    assert.equal(reducedSnow.hasAttribute("data-paused"), false);
    assert.equal(reducedSnow.hasAttribute("data-reduced"), true);
    assert.equal(reducedSnow.hidden, false);
    assert.equal(reducedSnow.querySelector(".platform-snowfield"), null);
    assert.ok(frameOf(host, "snowfall")!.hasAttribute("data-reduced"));
    assert.equal(layerOf(host, "summer-pond"), null);
    assert.notEqual(reducedSnow, snowLayer);
    stage.destroy();
    assert.equal(host.children.length, 0);
  } finally {
    dom.window.close();
  }
});

void test("分层重排保留两层的存活节点、同级边饰顺序和前景节日的融合状态", () => {
  const { dom, host } = domPage("<aside></aside><main></main>");
  const backgroundHost = dom.window.document.querySelector("aside")!;
  const effects = ["snowfall", "solar-dongzhi", "santa-flight", "spring-blossoms", "summer-pond"];
  const stage = mountDecorationStage(host, { effects, backgroundHost });
  try {
    const solar = layerOf(backgroundHost, "solar-dongzhi")!;
    const snow = layerOf(host, "snowfall")!.querySelector(".platform-snow-crystal");
    const frame = frameOf(backgroundHost, "solar-dongzhi")!;
    let blend = "";
    parse(readFileSync(new URL("../dist/style.css", import.meta.url), "utf8")).walkRules(rule => {
      if (rule.selector.startsWith(":has(") && rule.selector.endsWith('.fuyao-perimeter-frame[data-frame-tier="solar"]')) {
        blend = rule.selector;
      }
    });
    assert.ok(snow);
    assert.ok(frame.matches(blend));
    assert.deepEqual(layerIds(host), ["snowfall", "santa-flight", "spring-blossoms"]);
    assert.deepEqual(layerIds(backgroundHost), ["solar-dongzhi", "summer-pond"]);
    assert.deepEqual(frameIds(host), []);
    stage.update({ effects: [...effects].reverse(), paused: true });
    assert.ok(frame.hasAttribute("data-paused"));
    assert.ok(!frame.matches(blend));
    assert.deepEqual(layerIds(host), ["spring-blossoms", "santa-flight", "snowfall"]);
    assert.deepEqual(layerIds(backgroundHost), ["summer-pond", "solar-dongzhi"]);
    assert.deepEqual(frameIds(backgroundHost).filter(id => id !== "solar-dongzhi"), ["summer-pond", "spring-blossoms", "snowfall"]);
    stage.update({ effects: ["solar-dongzhi", "snowfall"], paused: false });
    assert.equal(layerOf(backgroundHost, "solar-dongzhi"), solar);
    assert.equal(layerOf(host, "snowfall")!.querySelector(".platform-snow-crystal"), snow);
    assert.equal(frameOf(backgroundHost, "solar-dongzhi"), frame);
    assert.ok(!frame.matches(blend));
    assert.equal(backgroundHost.querySelector(".fuyao-decoration-tier"), null);
  } finally {
    stage.destroy();
    dom.window.close();
  }
  assert.equal(host.childElementCount + backgroundHost.childElementCount, 0);
});

void test("黑白悼念独占生效时段，显式停用、无可用效果或超出日期范围时正常叠加", () => {
  const memorial = { id: "date", effect: "memorial-day", enabled: true, schedule: { mode: "holiday", holiday: "memorial-day" } } as const;
  const all = new Set([...available, memorial.effect]);
  const date = Temporal.PlainDateTime.from("2026-12-13T10:00");
  const input = {
    rules: [...rules, memorial], manualEnabled: true, manualItems: [{ id: "a", effect: "fireworks" }],
  };
  assert.deepEqual(selectDecorationRules(input.rules, all, date), [memorial]);
  assert.deepEqual(selectDisplayEffects(input, all, date), ["memorial-day"]);
  assert.deepEqual(selectDisplayEffects({ ...input, manualItems: [...input.manualItems, { id: "m", effect: "memorial-day" }] }, all, now), ["memorial-day"]);
  assert.deepEqual(selectDisplayEffects({ ...input, scheduleEnabled: false }, all, date), ["fireworks"]);
  const regular = ["fireworks", "snowfall", "winter-village"];
  assert.deepEqual(selectDisplayEffects(input, available, date), regular);
  for (const override of [{ enabled: false }, { dateRange: { start: "2027-01-01", end: "2027-12-31" } }]) {
    assert.deepEqual(selectDisplayEffects({ ...input, rules: [...rules, { ...memorial, ...override }] }, all, date), regular);
  }
});

void test("默认目录只排一项冬季，平安夜和跨年夜自当地 18 点开始，清明三层叠加", () => {
  const effects = decorationPacks.flatMap(pack => pack.effects);
  const ids = new Set(effects.map(effect => effect.id));
  const presets = effects.flatMap(effect => (effect.presets ?? []).map(preset => ({
    id: `preset:${effect.id}:${preset.id}`, effect: effect.id, enabled: preset.default !== false, schedule: preset.schedule,
  })));
  for (const preset of presets) assert.deepEqual(normalizeDecorationSchedule(preset.schedule), preset.schedule);
  assert.deepEqual(presets.filter(({ schedule }) => schedule.mode === "period" && schedule.period === "winter")
    .map(p => p.id), ["preset:snowfall:winter"]);
  assert.ok(!presets.some(p => p.effect === "fireworks" && p.schedule.mode === "daily"));
  const at = (when: string) => selectDisplayEffects({ rules: presets }, ids, Temporal.PlainDateTime.from(when));
  const christmas = ["winter-village", "santa-flight", "snowfall"];
  assert.deepEqual(at("2026-12-13T00:00"), ["memorial-day"]);
  assert.deepEqual(at("2026-12-13T23:59"), ["memorial-day"]);
  assert.deepEqual(at("2026-12-14T00:00"), ["snowfall"]);
  assert.deepEqual(at("2026-12-24T17:59"), ["snowfall"]);
  assert.deepEqual(at("2026-12-24T18:00"), christmas);
  assert.deepEqual(at("2026-12-25T23:59"), christmas);
  assert.deepEqual(at("2026-12-26T19:30"), ["snowfall"]);
  assert.deepEqual(at("2026-12-31T17:59"), ["snowfall"]);
  assert.deepEqual(at("2026-12-31T18:00"), ["fireworks", "snowfall"]);
  assert.deepEqual(at("2027-01-01T00:00"), ["fireworks", "snowfall"]);
  assert.deepEqual(at("2027-02-05T18:00"), ["fireworks", "snowfall"]);
  assert.deepEqual(at("2026-04-05T10:00"), ["willow-rain", "solar-qingming", "spring-blossoms"]);
});
