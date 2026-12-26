import type { Temporal as TemporalTypes } from "@js-temporal/polyfill";
import { Temporal } from "./calendar.js";
import { memorialEffect } from "./memorial.js";
import { isDecorationScheduled, selectDecorationRules, type DecorationRule } from "./schedule.js";

type Day = TemporalTypes.PlainDate;

const zh = {
  active: "当前生效", calendar: "装饰日历", previous: "上个月", next: "下个月",
  today: "今天", emptyActive: "当前没有生效的装饰", emptyDay: "当天没有安排装饰",
  allDay: "全天", timeRange: (start: string, end: string) => `${start} 至 ${end}`, timeSeparator: "、",
  total: (count: number) => `${count} 项装饰`,
};
const en: typeof zh = {
  active: "Active now", calendar: "Decoration calendar", previous: "Previous month", next: "Next month",
  today: "Today", emptyActive: "No decorations active now", emptyDay: "No decorations scheduled",
  allDay: "All day", timeRange: (start, end) => `${start}–${end}`, timeSeparator: ", ",
  total: count => `${count} decoration${count === 1 ? "" : "s"}`,
};

export interface DecorationCalendarData {
  rules: readonly DecorationRule[];
  labels: ReadonlyMap<string, string>;
}

export interface DecorationCalendarOptions extends DecorationCalendarData {
  locale?: string;
  timeZone?: string;
  strings?: Partial<typeof zh>;
}

type DaySlot = { start: string; end: string };
const dayStart = "00:00";
const dayEnd = "24:00";

function* slotsForRule(rule: DecorationRule, available: ReadonlySet<string>, day: Day) {
  const { schedule, dateRange } = rule;
  const compareDates = Temporal.PlainDate.compare;
  if (!rule.enabled || !available.has(rule.effect) ||
    (dateRange && (compareDates(day, dateRange.start) < 0 || compareDates(day, dateRange.end) > 0))) return;
  let times: (string | undefined)[] = [];
  switch (schedule.mode) {
    case "calendar": times = [schedule.startTime, schedule.endTime]; break;
    case "daily": times = [schedule.start, schedule.end]; break;
    case "custom": {
      const prefix = day.toString() + "T";
      times = [schedule.start, schedule.end].filter(time => time.startsWith(prefix)).map(time => time.slice(11));
      break;
    }
  }
  // Between wall-clock boundaries, the normal schedule matcher is constant.
  const boundaries = [...new Set([dayStart, ...times.filter(time => time !== undefined)])].sort();
  boundaries.push(dayEnd);
  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i];
    if (isDecorationScheduled(schedule, day.toPlainDateTime(start))) yield { start, end: boundaries[i + 1] };
  }
}

/** A date includes each effect with a nonempty activation interval on that local civil day. */
export function decorationsOnDate(rules: readonly DecorationRule[], available: ReadonlySet<string>, day: Day): string[] {
  return [...decorationSlotsOnDate(rules, available, day).keys()];
}

function excludeSlot(slots: DaySlot[], blocked: DaySlot) {
  const visible: DaySlot[] = [];
  for (const { start, end } of slots) {
    if (end <= blocked.start || start >= blocked.end) visible.push({ start, end });
    else {
      if (start < blocked.start) visible.push({ start, end: blocked.start });
      if (end > blocked.end) visible.push({ start: blocked.end, end });
    }
  }
  return visible;
}

function decorationSlotsOnDate(rules: readonly DecorationRule[], available: ReadonlySet<string>, day: Day) {
  const byEffect = new Map<string, DaySlot[]>();
  for (const rule of rules) {
    for (const slot of slotsForRule(rule, available, day)) {
      const slots = byEffect.get(rule.effect);
      if (slots) slots.push(slot);
      else byEffect.set(rule.effect, [slot]);
    }
  }
  for (const [id, slots] of byEffect) {
    slots.sort((a, b) => a.start.localeCompare(b.start));
    const merged: DaySlot[] = [];
    for (const slot of slots) {
      const previous = merged.at(-1);
      if (!previous || previous.end < slot.start) merged.push(slot);
      else if (previous.end < slot.end) previous.end = slot.end;
    }
    byEffect.set(id, merged);
  }
  // Subtract only the active mourning intervals. A partial-day rule leaves both sides visible.
  const memorial = byEffect.get(memorialEffect);
  if (memorial) {
    for (const [id, slots] of byEffect) {
      if (id === memorialEffect) continue;
      const visible = memorial.reduce(excludeSlot, slots);
      if (visible.length) byEffect.set(id, visible);
      else byEffect.delete(id);
    }
  }
  return byEffect;
}

export function mountDecorationCalendar(host: HTMLElement, options: DecorationCalendarOptions) {
  const doc = host.ownerDocument;
  const view = doc.defaultView;
  const locale = options.locale ?? doc.documentElement.lang ?? "zh-CN";
  const language = locale || "zh-CN";
  const strings = { ...(/^zh\b/i.test(language) ? zh : en), ...options.strings };
  const zone = options.timeZone ?? Temporal.Now.timeZoneId();
  const wallClock = () => Temporal.Now.zonedDateTimeISO(zone).toPlainDateTime();
  const monthDisplay = new Intl.DateTimeFormat(language, { month: "long", year: "numeric", timeZone: "UTC" });
  const dateDisplay = new Intl.DateTimeFormat(language, { dateStyle: "full", timeZone: "UTC" });
  const weekdayDisplay = new Intl.DateTimeFormat(language, { weekday: "short", timeZone: "UTC" });
  const asUTC = (day: Day) => new Date(day.toString() + "T12:00:00Z");
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", title = "") => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (title) node.textContent = title;
    return node;
  };
  const button = (name: string, text: string, action: () => void) => {
    const node = element("button", "", text);
    node.type = "button";
    node.setAttribute("aria-label", name);
    node.addEventListener("click", action);
    return node;
  };

  let { rules, labels } = options;
  let available = new Set(labels.keys());
  let selected = wallClock().toPlainDate();
  let month = selected.with({ day: 1 });
  let drawnToday = "";
  let timer: number | undefined;
  const activeIndicators = new Map<string, HTMLSpanElement>();
  const noActive = element("p", "fuyao-calendar-empty", strings.emptyActive);
  const panel = element("section", "fuyao-calendar");
  const calendar = element("div", "fuyao-calendar-body");
  const title = element("h3", "", strings.calendar);
  const caption = element("div", "fuyao-calendar-month");
  caption.setAttribute("aria-live", "polite");
  const header = element("div", "fuyao-calendar-head");
  const controls = element("div", "fuyao-calendar-controls");
  const go = (months: number) => {
    month = month.add({ months });
    selected = month;
    renderGrid(false);
  };
  controls.append(button(strings.previous, "‹", () => go(-1)), button(strings.today, strings.today, () => {
    selected = wallClock().toPlainDate();
    month = selected.with({ day: 1 });
    renderGrid(false);
  }), button(strings.next, "›", () => go(1)));
  header.append(caption, controls);
  const week = element("div", "fuyao-calendar-week");
  week.setAttribute("aria-hidden", "true");
  for (let day = 0; day < 7; day++) {
    week.append(element("span", "", weekdayDisplay.format(new Date(Date.UTC(2020, 0, 6 + day)))));
  }
  const grid = element("div", "fuyao-calendar-grid");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", strings.calendar);
  const detail = element("div", "fuyao-calendar-detail");
  detail.setAttribute("aria-live", "polite");
  calendar.append(title, header, week, grid, detail);
  panel.append(calendar);
  host.append(panel);

  function updateActive(now: ReturnType<typeof wallClock>) {
    if (!selected.equals(now.toPlainDate()) || activeIndicators.size === 0) return;
    const active = new Set(selectDecorationRules(rules, available, now).map(rule => rule.effect));
    for (const [effect, indicator] of activeIndicators) {
      const hidden = !active.has(effect);
      if (indicator.hidden !== hidden) indicator.hidden = hidden;
    }
    if (noActive.hidden !== (active.size !== 0)) noActive.hidden = active.size !== 0;
  }

  function renderDetail(now: ReturnType<typeof wallClock>) {
    activeIndicators.clear();
    detail.replaceChildren(element("h4", "", dateDisplay.format(asUTC(selected))));
    const schedule = decorationSlotsOnDate(rules, available, selected);
    if (!schedule.size) {
      detail.append(element("p", "fuyao-calendar-empty", strings.emptyDay));
      return;
    }
    const showActive = selected.equals(now.toPlainDate());
    const list = element("ul", "fuyao-calendar-list");
    list.setAttribute("role", "list");
    for (const [id, slots] of schedule) {
      const item = element("li", "fuyao-calendar-entry");
      const name = element("div", "fuyao-calendar-entry-name");
      name.append(element("span", "", labels.get(id) ?? id));
      if (showActive) {
        const indicator = element("span", "fuyao-calendar-status", strings.active);
        indicator.hidden = true;
        activeIndicators.set(id, indicator);
        name.append(indicator);
      }
      const time = slots.map(({ start, end }) => start === dayStart && end === dayEnd ? strings.allDay
        : strings.timeRange(start, end)).join(strings.timeSeparator);
      item.append(name, element("span", "fuyao-calendar-time", time));
      list.append(item);
    }
    updateActive(now);
    if (showActive) detail.append(noActive);
    detail.append(list);
  }

  function renderGrid(focusSelected: boolean, now = wallClock()) {
    const today = now.toPlainDate().toString();
    drawnToday = today;
    caption.textContent = monthDisplay.format(asUTC(month));
    grid.replaceChildren();
    const first = month.subtract({ days: month.dayOfWeek - 1 });
    const cells = Math.ceil((month.dayOfWeek - 1 + month.daysInMonth) / 7) * 7;
    for (let i = 0; i < cells; i++) {
      const day = first.add({ days: i });
      const isSelected = day.equals(selected);
      const isToday = day.toString() === today;
      const effects = day.month === month.month ? decorationsOnDate(rules, available, day) : [];
      if (day.month !== month.month) {
        const blank = element("span", "fuyao-calendar-blank", String(day.day));
        blank.setAttribute("aria-hidden", "true");
        grid.append(blank);
        continue;
      }
      const cell = button(
        effects.length ? `${dateDisplay.format(asUTC(day))} · ${strings.total(effects.length)}` : dateDisplay.format(asUTC(day)),
        String(day.day), () => { selected = day; renderGrid(true); },
      );
      cell.className = "fuyao-calendar-day";
      cell.dataset.day = day.toString();
      cell.toggleAttribute("data-multiple", effects.length > 1);
      if (effects.length === 1 && effects[0] === memorialEffect) {
        cell.setAttribute("data-memorial", "");
        cell.setAttribute("aria-label", `${dateDisplay.format(asUTC(day))} · ${labels.get(memorialEffect)}`);
      }
      cell.tabIndex = isSelected ? 0 : -1;
      cell.setAttribute("aria-pressed", String(isSelected));
      if (isToday) cell.setAttribute("aria-current", "date");
      if (effects.length) cell.append(element("span", "fuyao-calendar-count", String(effects.length)));
      grid.append(cell);
      if (isSelected && focusSelected) cell.focus();
    }
    renderDetail(now);
  }

  grid.addEventListener("keydown", event => {
    if (!(event.target instanceof doc.defaultView!.HTMLButtonElement)) return;
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    selected = selected.add({ days: delta });
    month = selected.with({ day: 1 });
    renderGrid(true);
  });

  function tick() {
    if (timer !== undefined) view?.clearTimeout(timer);
    const now = wallClock();
    if (drawnToday !== now.toPlainDate().toString()) renderGrid(grid.contains(doc.activeElement), now);
    else updateActive(now);
    if (!doc.hidden) timer = view?.setTimeout(tick, 60_000 - Date.now() % 60_000);
  }

  doc.addEventListener("visibilitychange", tick);
  tick();
  return {
    update(data: DecorationCalendarData) {
      ({ rules, labels } = data);
      available = new Set(labels.keys());
      renderGrid(grid.contains(doc.activeElement));
      tick();
    },
    destroy() {
      if (timer !== undefined) view?.clearTimeout(timer);
      doc.removeEventListener("visibilitychange", tick);
      panel.remove();
    },
  };
}
