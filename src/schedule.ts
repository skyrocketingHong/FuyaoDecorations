import { calendarSolarTermName, matchesCalendarInterval, normalizeCalendarInterval, type CalendarInterval } from "./calendar.js";
import { Temporal } from "./calendar.js";
import { memorialEffect } from "./memorial.js";

export const decorationSolarTerms = [
  { id: "lichun", label: "立春" }, { id: "yushui", label: "雨水" }, { id: "jingzhe", label: "惊蛰" },
  { id: "chunfen", label: "春分" }, { id: "qingming", label: "清明" }, { id: "guyu", label: "谷雨" },
  { id: "lixia", label: "立夏" }, { id: "xiaoman", label: "小满" }, { id: "mangzhong", label: "芒种" },
  { id: "xiazhi", label: "夏至" }, { id: "xiaoshu", label: "小暑" }, { id: "dashu", label: "大暑" },
  { id: "liqiu", label: "立秋" }, { id: "chushu", label: "处暑" }, { id: "bailu", label: "白露" },
  { id: "qiufen", label: "秋分" }, { id: "hanlu", label: "寒露" }, { id: "shuangjiang", label: "霜降" },
  { id: "lidong", label: "立冬" }, { id: "xiaoxue", label: "小雪" }, { id: "daxue", label: "大雪" },
  { id: "dongzhi", label: "冬至" }, { id: "xiaohan", label: "小寒" }, { id: "dahan", label: "大寒" },
] as const;
export type SolarTermId = (typeof decorationSolarTerms)[number]["id"];

export const decorationHolidays = [
  { id: "new-year", label: "元旦", calendar: "gregorian", start: "01-01" },
  { id: "new-years-eve", label: "除夕", calendar: "lunar", start: "eve" },
  { id: "spring-festival", label: "春节", calendar: "lunar", start: "01-01" },
  { id: "lantern-festival", label: "元宵节", calendar: "lunar", start: "01-15" },
  { id: "qingming", label: "清明节", calendar: "gregorian", start: "qingming" },
  { id: "labour-day", label: "劳动节", calendar: "gregorian", start: "05-01" },
  { id: "dragon-boat", label: "端午节", calendar: "lunar", start: "05-05" },
  { id: "qixi", label: "七夕节", calendar: "lunar", start: "07-07" },
  { id: "mid-autumn", label: "中秋节", calendar: "lunar", start: "08-15" },
  { id: "double-ninth", label: "重阳节", calendar: "lunar", start: "09-09" },
  { id: "national-day", label: "国庆节", calendar: "gregorian", start: "10-01" },
  { id: "memorial-day", label: "国家公祭日", calendar: "gregorian", start: "12-13" },
  { id: "christmas", label: "圣诞节", calendar: "gregorian", start: "12-25" },
] as const;

export const decorationPeriods = [
  { id: "spring", label: "春季（3 月至 5 月）", months: [3, 4, 5] },
  { id: "summer", label: "夏季（6 月至 8 月）", months: [6, 7, 8] },
  { id: "autumn", label: "秋季（9 月至 11 月）", months: [9, 10, 11] },
  { id: "winter", label: "冬季（12 月至次年 2 月）", months: [12, 1, 2] },
] as const;

export type DecorationHolidayId = (typeof decorationHolidays)[number]["id"];
export type DecorationPeriodId = (typeof decorationPeriods)[number]["id"];
export type DecorationSchedule =
  | CalendarInterval
  | { mode: "always" }
  | { mode: "solar-term"; term: SolarTermId }
  | { mode: "holiday"; holiday: DecorationHolidayId }
  | { mode: "period"; period: DecorationPeriodId }
  | { mode: "daily"; start: string; end: string }
  | { mode: "custom"; start: string; end: string };

export type DecorationDateRange = { start: string; end: string };
export type DecorationRule = {
  id: string;
  effect: string;
  enabled: boolean;
  schedule: DecorationSchedule;
  dateRange?: DecorationDateRange;
};

const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const calendarTime = /^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const calendarDate = /^(?!0000)\d{4}-\d{2}-\d{2}$/;

function isClockTime(value: unknown): value is string {
  return typeof value === "string" && value.length === 5 && clockTime.test(value);
}

function isCalendarTimeText(value: unknown): value is string {
  return typeof value === "string" && value.length === 16 && calendarTime.test(value);
}

export function normalizeDecorationDateRange(value: unknown): DecorationDateRange | undefined {
  if (!value || typeof value !== "object") return;
  const { start, end } = value as Record<string, unknown>;
  if (typeof start !== "string" || typeof end !== "string" || start.length !== 10 || end.length !== 10 ||
    !calendarDate.test(start) || !calendarDate.test(end)) return;
  try {
    if (Temporal.PlainDate.compare(start, end) <= 0) return { start, end };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
  }
}

export function normalizeDecorationSchedule(value: unknown): DecorationSchedule | undefined {
  if (!value || typeof value !== "object") return;
  const { mode, term, holiday, period, start, end } = value as Record<string, unknown>;
  switch (mode) {
    case "calendar": return normalizeCalendarInterval(value);
    case "always":
      return { mode };
    case "solar-term": {
      const entry = decorationSolarTerms.find(item => item.id === term);
      if (entry && Object.keys(value).length === 2) return { mode, term: entry.id };
      break;
    }
    case "holiday": {
      const entry = decorationHolidays.find(({ id }) => id === holiday);
      if (entry) return { mode, holiday: entry.id };
      break;
    }
    case "period": {
      const entry = decorationPeriods.find(({ id }) => id === period);
      if (entry) return { mode, period: entry.id };
      break;
    }
    case "daily":
      if (isClockTime(start) && isClockTime(end) && Temporal.PlainTime.compare(start, end) !== 0) return { mode, start, end };
      break;
    case "custom": {
      if (!isCalendarTimeText(start) || !isCalendarTimeText(end)) break;
      try {
        if (Temporal.PlainDateTime.compare(start, end) < 0) return { mode, start, end };
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
      }
      break;
    }
  }
}

export function isDecorationScheduled(schedule: DecorationSchedule, now = Temporal.Now.plainDateTimeISO()): boolean {
  switch (schedule.mode) {
    case "calendar": return matchesCalendarInterval(schedule, now);
    case "always":
      return true;
    case "solar-term": {
      const name = decorationSolarTerms.find(item => item.id === schedule.term)?.label;
      return !!name && calendarSolarTermName(now) === name;
    }
    case "holiday": {
      const holiday = decorationHolidays.find(({ id }) => id === schedule.holiday);
      return !!holiday && matchesCalendarInterval({ mode: "calendar", calendar: holiday.calendar, start: holiday.start,
        days: 1, repeat: "yearly" }, now);
    }
    case "period": {
      const period = decorationPeriods.find(({ id }) => id === schedule.period);
      return period?.months.some((month) => month === now.month) ?? false;
    }
    case "daily": {
      const time = now.toPlainTime();
      const afterStart = Temporal.PlainTime.compare(time, schedule.start) >= 0;
      const beforeEnd = Temporal.PlainTime.compare(time, schedule.end) < 0;
      return Temporal.PlainTime.compare(schedule.start, schedule.end) < 0
        ? afterStart && beforeEnd
        : afterStart || beforeEnd;
    }
    case "custom":
      return Temporal.PlainDateTime.compare(now, schedule.start) >= 0 && Temporal.PlainDateTime.compare(now, schedule.end) < 0;
  }
}

export function selectDecorationRules(rules: readonly DecorationRule[], availableEffects: ReadonlySet<string>,
  now = Temporal.Now.plainDateTimeISO(),
): DecorationRule[] {
  const today = now.toPlainDate();
  const selected = new Set<string>();
  const matches = rules.filter(({ enabled, effect, dateRange, schedule }) => {
    if (!enabled || !availableEffects.has(effect) || selected.has(effect) ||
      (dateRange && (Temporal.PlainDate.compare(today, dateRange.start) < 0 || Temporal.PlainDate.compare(today, dateRange.end) > 0)) ||
      !isDecorationScheduled(schedule, now)) return false;
    selected.add(effect);
    return true;
  });
  const memorial = matches.find(rule => rule.effect === memorialEffect);
  return memorial ? [memorial] : matches;
}

export function selectDecorationRule(rules: readonly DecorationRule[], availableEffects: ReadonlySet<string>,
  now = Temporal.Now.plainDateTimeISO(),
): DecorationRule | undefined {
  return selectDecorationRules(rules, availableEffects, now)[0];
}

export function sameDecorationSchedule(a: DecorationSchedule, b: DecorationSchedule): boolean {
	const left: Record<string, unknown> = a;
	const right: Record<string, unknown> = b;
	return Object.keys(left).every(key => left[key] === right[key]) &&
		Object.keys(right).every(key => right[key] === left[key]);
}
