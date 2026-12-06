import type { Temporal as TemporalTypes } from "@js-temporal/polyfill";
import { Temporal } from "./calendar.js";
import { selectDecorationRules, type DecorationRule } from "./schedule.js";

type Day = TemporalTypes.PlainDate;

const zh = {
  active: "当前生效", calendar: "装饰日历", previous: "上个月", next: "下个月",
  today: "今天", emptyActive: "当前没有生效的装饰", emptyDay: "当天没有安排装饰",
  total: (count: number) => `${count} 项装饰`,
};
const en: typeof zh = {
  active: "Active now", calendar: "Decoration calendar", previous: "Previous month", next: "Next month",
  today: "Today", emptyActive: "No decorations active now", emptyDay: "No decorations scheduled",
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

/** A date includes each effect with a nonempty activation interval on that local civil day. */
export function decorationsOnDate(rules: readonly DecorationRule[], available: ReadonlySet<string>, day: Day): string[] {
  const effects = new Set<string>();
  for (const rule of rules) {
    if (!rule.enabled || !available.has(rule.effect) || effects.has(rule.effect)) continue;
    const schedule = rule.schedule;
    // A new active interval can only begin at midnight or this rule's start time.
    const start = schedule.mode === "calendar" ? schedule.startTime
      : schedule.mode === "daily" ? schedule.start
      : schedule.mode === "custom" && schedule.start.startsWith(day.toString() + "T") ? schedule.start.slice(11) : undefined;
    if (selectDecorationRules([rule], available, day.toPlainDateTime()).length ||
      (start && selectDecorationRules([rule], available, day.toPlainDateTime(start)).length)) effects.add(rule.effect);
  }
  return [...effects];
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
  let activeKey = "";
  let timer: number | undefined;
  const panel = element("section", "fuyao-calendar");
  const activeBox = element("div", "fuyao-calendar-active");
  const activeItems = element("div");
  activeBox.append(element("h3", "", strings.active), activeItems);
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
  panel.append(activeBox, calendar);
  host.append(panel);

  function renderList(target: HTMLElement, effects: readonly string[], empty: string) {
    target.replaceChildren();
    if (!effects.length) {
      target.append(element("p", "fuyao-calendar-empty", empty));
      return;
    }
    const list = element("ol", "fuyao-calendar-list");
    for (const id of effects) list.append(element("li", "", labels.get(id) ?? id));
    target.append(list);
  }

  function renderGrid(focusSelected: boolean) {
    const today = wallClock().toPlainDate().toString();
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
      cell.tabIndex = isSelected ? 0 : -1;
      cell.setAttribute("aria-pressed", String(isSelected));
      if (isToday) cell.setAttribute("aria-current", "date");
      if (effects.length) cell.append(element("span", "fuyao-calendar-count", String(effects.length)));
      grid.append(cell);
      if (isSelected && focusSelected) cell.focus();
    }
    detail.replaceChildren(element("h4", "", dateDisplay.format(asUTC(selected))));
    const list = element("div");
    detail.append(list);
    renderList(list, decorationsOnDate(rules, available, selected), strings.emptyDay);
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
    const effects = selectDecorationRules(rules, available, now).map(rule => rule.effect);
    const key = JSON.stringify(effects.map(id => [id, labels.get(id)]));
    if (key !== activeKey) {
      activeKey = key;
      renderList(activeItems, effects, strings.emptyActive);
    }
    if (drawnToday !== now.toPlainDate().toString()) renderGrid(grid.contains(doc.activeElement));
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
