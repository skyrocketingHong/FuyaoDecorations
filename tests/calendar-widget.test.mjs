import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { Temporal } from "../dist/calendar.js";
import { decorationsOnDate, mountDecorationCalendar } from "../dist/calendar-widget.js";

const day = Temporal.PlainDate.from("2026-12-25");
const labels = new Map([["snowfall", "飘雪"], ["fireworks", "烟花"], ["late", "跨午夜"]]);
const rules = [
  { id: "christmas", effect: "snowfall", enabled: true, schedule: { mode: "holiday", holiday: "christmas" } },
  { id: "evening", effect: "fireworks", enabled: true, schedule: { mode: "daily", start: "21:00", end: "22:00" } },
  { id: "double", effect: "snowfall", enabled: true, schedule: { mode: "always" } },
  { id: "night", effect: "late", enabled: true, schedule: { mode: "custom", start: "2026-12-24T23:55", end: "2026-12-25T00:10" } },
];

test("calendar marks timed-only effects, deduplicates stacking and respects date ranges", () => {
  const available = new Set(labels.keys());
  assert.deepEqual(decorationsOnDate(rules, available, day), ["snowfall", "fireworks", "late"]);
  assert.deepEqual(decorationsOnDate(rules, available, day.add({ days: 1 })), ["fireworks", "snowfall"]);
  const constrained = { ...rules[1], dateRange: { start: "2026-12-26", end: "2026-12-26" } };
  assert.deepEqual(decorationsOnDate([constrained], available, day), []);
});

test("calendar shows active rules, provides date details and navigates by keyboard and month controls", () => {
  const dom = new JSDOM('<main id="host"></main>');
  const { document, KeyboardEvent } = dom.window;
  const host = document.querySelector("#host");
  const widget = mountDecorationCalendar(host, { rules, labels, locale: "zh-CN", timeZone: "Asia/Shanghai" });
  try {
    assert.match(host.textContent, /当前生效.*飘雪/s);
    assert.equal(host.querySelectorAll('[aria-current="date"]').length, 1);
    let selected = host.querySelector('[aria-pressed="true"]');
    const expected = Temporal.PlainDate.from(selected.dataset.day).add({ days: 7 }).toString();
    selected.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    selected = host.querySelector('[aria-pressed="true"]');
    assert.equal(selected.dataset.day, expected);
    assert.equal(document.activeElement, selected);
    const month = host.querySelector(".fuyao-calendar-month").textContent;
    host.querySelector('[aria-label="下个月"]').click();
    assert.notEqual(host.querySelector(".fuyao-calendar-month").textContent, month);
    widget.update({ rules: [], labels });
    assert.match(host.querySelector(".fuyao-calendar-active").textContent, /当前没有生效/);
    assert.equal(host.querySelectorAll(".fuyao-calendar-count").length, 0);
  } finally {
    widget.destroy();
    assert.equal(host.children.length, 0);
    dom.window.close();
  }
});
