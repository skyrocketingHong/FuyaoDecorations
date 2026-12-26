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

test("calendar lists each effect once with merged local time slots and updates active status in the selected day", (t) => {
  let now = "2026-12-25T00:05";
  t.mock.method(Temporal.Now, "zonedDateTimeISO", (zone) => Temporal.ZonedDateTime.from(`${now}[${zone}]`));
  const dom = new JSDOM('<main id="host"></main>');
  const { document, Event } = dom.window;
  const host = document.querySelector("#host");
  const ranges = [
    ...rules,
    { id: "overlap", effect: "fireworks", enabled: true, schedule: { mode: "daily", start: "21:30", end: "22:15" } },
    { id: "adjacent", effect: "fireworks", enabled: true, schedule: { mode: "daily", start: "22:15", end: "22:30" } },
    { id: "morning", effect: "fireworks", enabled: true, schedule: { mode: "daily", start: "07:00", end: "08:00" } },
    { id: "overnight", effect: "owl", enabled: true, schedule: { mode: "daily", start: "23:00", end: "01:00" } },
    { id: "multi", effect: "multi", enabled: true, schedule: {
      mode: "calendar", calendar: "gregorian", repeat: "once", start: "2026-12-24", days: 2, startTime: "22:00", endTime: "00:30"
    } },
  ];
  const widget = mountDecorationCalendar(host, {
    rules: ranges, labels: new Map([...labels, ["owl", "夜间"], ["multi", "多日"]]), locale: "zh-CN", timeZone: "Asia/Shanghai",
  });
  const names = () => [...host.querySelectorAll(".fuyao-calendar-entry-name > span:first-child")].map(node => node.textContent);
  const times = () => [...host.querySelectorAll(".fuyao-calendar-time")].map(node => node.textContent);
  const active = () => [...host.querySelectorAll(".fuyao-calendar-status:not([hidden])")].map(node => node.previousElementSibling.textContent);
  try {
    assert.deepEqual(names(), ["飘雪", "烟花", "跨午夜", "夜间", "多日"]);
    assert.deepEqual(times(), ["全天", "07:00 至 08:00、21:00 至 22:30", "00:00 至 00:10", "00:00 至 01:00、23:00 至 24:00", "00:00 至 00:30"]);
    assert.deepEqual(active(), ["飘雪", "跨午夜", "夜间", "多日"]);
    const firstEntry = host.querySelector(".fuyao-calendar-entry");
    now = "2026-12-25T00:10";
    document.dispatchEvent(new Event("visibilitychange"));
    assert.deepEqual(active(), ["飘雪", "夜间", "多日"]);
    assert.equal(host.querySelector(".fuyao-calendar-entry"), firstEntry);
    host.querySelector('[data-day="2026-12-24"]').click();
    assert.deepEqual(active(), []);
    assert.deepEqual(times(), ["07:00 至 08:00、21:00 至 22:30", "全天", "23:55 至 24:00", "00:00 至 01:00、23:00 至 24:00", "22:00 至 24:00"]);
  } finally {
    widget.destroy();
    dom.window.close();
  }
});

test("calendar navigates by keyboard and month controls and updates day details", () => {
  const dom = new JSDOM('<main id="host"></main>');
  const { document, KeyboardEvent } = dom.window;
  const host = document.querySelector("#host");
  const widget = mountDecorationCalendar(host, { rules, labels, locale: "zh-CN", timeZone: "Asia/Shanghai" });
  try {
    assert.equal(host.querySelectorAll(".fuyao-calendar-entry-name > span:first-child").length >= 1, true);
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
    assert.match(host.querySelector(".fuyao-calendar-detail").textContent, /当天没有安排/);
    assert.equal(host.querySelectorAll(".fuyao-calendar-count").length, 0);
  } finally {
    widget.destroy();
    assert.equal(host.children.length, 0);
    dom.window.close();
  }
});

test("the calendar removes only the mourning interval, including overnight and adjacent slots", t => {
  t.mock.method(Temporal.Now, "zonedDateTimeISO", zone => Temporal.ZonedDateTime.from(`2026-12-13T12:00[${zone}]`));
  const { window } = new JSDOM("<main></main>");
  const host = window.document.querySelector("main");
  const names = new Map([...labels, ["memorial-day", "黑白悼念"]]);
  const memorial = { id: "mourning", effect: "memorial-day", enabled: true, schedule: { mode: "holiday", holiday: "memorial-day" } };
  const others = [rules[2], rules[1]];
  const widget = mountDecorationCalendar(host, { labels: names, rules: [...others, memorial], locale: "zh-CN", timeZone: "Asia/Shanghai" });
  const cell = () => host.querySelector('[data-day="2026-12-13"]');
  const times = () => [...host.querySelectorAll(".fuyao-calendar-time")].map(node => node.textContent);
  try {
    assert.equal(cell().querySelector(".fuyao-calendar-count").textContent, "1");
    assert.match(cell().getAttribute("aria-label"), /黑白悼念/);
    assert.deepEqual(times(), ["全天"]);
    const timed = (start, end) => ({ ...memorial, id: start, schedule: { mode: "daily", start, end } });
    widget.update({ labels: names, rules: [...others, timed("21:00", "01:00"), timed("10:00", "12:00"), timed("12:00", "13:00")] });
    assert.ok(cell().hasAttribute("data-multiple"));
    assert.equal(cell().querySelector(".fuyao-calendar-count").textContent, "2");
    assert.deepEqual(times(), ["01:00 至 10:00、13:00 至 21:00", "00:00 至 01:00、10:00 至 13:00、21:00 至 24:00"]);
    assert.equal(host.querySelector(".fuyao-calendar-status:not([hidden])").previousElementSibling.textContent, "黑白悼念");
    widget.update({ labels: names, rules: [...others, { ...memorial, enabled: false }] });
    assert.deepEqual(times(), ["全天", "21:00 至 22:00"]);
  } finally {
    widget.destroy();
    window.close();
  }
});
