import assert from "node:assert/strict";
import test from "node:test";
import {
  calendarStartDate, matchesCalendarInterval, normalizeCalendarInterval, toLunarDateText, type CalendarInterval,
} from "../dist/calendar.js";
import { Temporal } from "../dist/calendar.js";

const rule: CalendarInterval = { mode: "calendar", calendar: "gregorian", start: "2024-12-31", days: 1, repeat: "once" };
const matches = (overrides: Partial<CalendarInterval>, time: string) =>
  matchesCalendarInterval({ ...rule, ...overrides }, Temporal.PlainDateTime.from(time));

void test("日期与时刻严格校验，缺省边界覆盖整日", () => {
  for (const invalid of [
    { start: "2023-02-29" }, { start: "0000-01-01" }, { start: "2025-06L-01" }, { start: "2025-eve" },
    { calendar: "lunar", start: "2024-06L-01" }, { calendar: "lunar", start: "2024-qingming" },
    { days: 0 }, { days: 367 }, { days: 1.5 }, { repeat: "monthly" }, { repeat: "daily", count: 0 },
    { endTime: "00:00" }, { startTime: "09:00", endTime: "09:00" }, { startTime: "24:00" },
  ]) assert.equal(normalizeCalendarInterval({ ...rule, ...invalid }), undefined, JSON.stringify(invalid));
  assert.deepEqual(normalizeCalendarInterval(rule), rule);
  assert.equal(matches({}, "2024-12-31T23:59:59"), true);
  assert.equal(matches({}, "2025-01-01T00:00"), false);
  const overnight: Partial<CalendarInterval> = { days: 2, startTime: "23:00", endTime: "01:00", repeat: "yearly" };
  assert.equal(matches(overnight, "2025-12-31T22:59"), false);
  assert.equal(matches(overnight, "2025-12-31T23:00"), true);
  assert.equal(matches(overnight, "2026-01-01T00:59"), true);
  assert.equal(matches(overnight, "2026-01-01T01:00"), false);
});

void test("闰日与闰月只计实际出现次数，普通月独立匹配", () => {
  const leapDay: Partial<CalendarInterval> = { start: "2024-02-29", repeat: "yearly", count: 2 };
  assert.equal(matches(leapDay, "2025-02-28T12:00"), false);
  assert.equal(matches(leapDay, "2028-02-29T12:00"), true);
  assert.equal(matches(leapDay, "2032-02-29T12:00"), false);
  const leapMonth: Partial<CalendarInterval> = { calendar: "lunar", start: "2025-06L-01", repeat: "yearly", count: 2 };
  assert.equal(matches(leapMonth, "2025-06-25T00:00"), false);
  assert.equal(matches(leapMonth, "2025-07-25T00:00"), true);
  const leapAnniversary = (year: number) => calendarStartDate("lunar", "2025-06L-01", year)!.toString() + "T00:00";
  assert.equal(matches(leapMonth, leapAnniversary(2036)), true);
  assert.equal(matches(leapMonth, leapAnniversary(2055)), false);
  assert.equal(toLunarDateText(Temporal.PlainDate.from("2025-07-25")), "2025-06L-01");
});

void test("二十四节气与大小月除夕按年换算，常见农历节日与公历日期相符", () => {
  for (const [calendar, start, dates] of [
    ["gregorian", "2020-qingming", ["2024-04-04", "2026-04-05", "2027-04-05"]],
    ["lunar", "2020-eve", ["2024-02-09", "2025-01-28", "2026-02-16", "2027-02-05"]],
    ["lunar", "2020-01-01", ["2026-02-17", "2027-02-06"]],
    ["lunar", "2020-05-05", ["2026-06-19"]],
    ["lunar", "2020-08-15", ["2026-09-25"]],
  ] as const) {
    for (const date of dates) {
      const expected = Temporal.PlainDate.from(date);
      const schedule: CalendarInterval = { ...rule, calendar, start, repeat: "yearly" };
      assert.equal(matchesCalendarInterval(schedule, expected.toPlainDateTime()), true, date);
      assert.equal(matchesCalendarInterval(schedule, expected.add({ days: 1 }).toPlainDateTime()), false, date);
    }
  }
});

void test("有期限的每日和每周排班覆盖最后一次结束前的多日重叠", () => {
  const daily: Partial<CalendarInterval> = { repeat: "daily", startTime: "20:00", days: 3, endTime: "06:00", count: 2 };
  assert.equal(matches(daily, "2024-12-30T20:00"), false);
  assert.equal(matches(daily, "2025-01-01T16:00"), true);
  assert.equal(matches(daily, "2025-01-03T05:59"), true);
  assert.equal(matches(daily, "2025-01-03T06:00"), false);
  const weekly: Partial<CalendarInterval> = { repeat: "weekly", days: 2, count: 2 };
  assert.equal(matches(weekly, "2025-01-02T12:00"), false);
  assert.equal(matches(weekly, "2025-01-08T23:59"), true);
  assert.equal(matches(weekly, "2025-01-14T00:00"), false);
});

void test("周期只存参与匹配的日期部分，已保存用户规则保留独立生效边界", () => {
  const base = { ...rule, repeat: "yearly", start: "2040-12-25" };
  assert.deepEqual(normalizeCalendarInterval(base), { ...base, start: "12-25", since: "2040-12-25" });
  assert.deepEqual(normalizeCalendarInterval(base, { preset: true }), { ...base, start: "12-25" });
  assert.deepEqual(normalizeCalendarInterval({ ...base, repeat: "daily", count: 2 }), {
    mode: "calendar", calendar: "gregorian", days: 1, repeat: "daily", count: 2, since: "2040-12-25",
  });
  assert.equal(normalizeCalendarInterval({ ...base, start: "02-30" }), undefined);
  assert.equal(normalizeCalendarInterval({ ...base, start: "12-25", count: 2 }), undefined);
  assert.equal(normalizeCalendarInterval({ ...base, start: "12-25", month: 2 }), undefined);
  assert.equal(matches({ repeat: "yearly", start: "12-25" }, "1999-12-25T12:00"), true);
});

void test("月份、日期与分钟组合，跨月延续且仅计实际发生次数", () => {
  const winter: Partial<CalendarInterval> = { repeat: "daily", start: undefined, month: 12, startTime: "08:30", endTime: "09:00" };
  assert.equal(matches(winter, "2027-12-03T08:29"), false);
  assert.equal(matches(winter, "2027-12-03T08:30"), true);
  assert.equal(matches(winter, "2027-12-03T09:00"), false);
  assert.equal(matches(winter, "2027-11-03T08:45"), false);
  const limited: Partial<CalendarInterval> = { ...winter, days: 2, since: "2026-12-31", count: 2 };
  assert.equal(matches(limited, "2027-01-01T08:59"), true);
  assert.equal(matches(limited, "2027-12-02T09:00"), false);
  const monthly: Partial<CalendarInterval> = { repeat: "monthly", start: "31", count: 2, since: "2027-01-31" };
  assert.equal(matches(monthly, "2027-02-28T12:00"), false);
  assert.equal(matches(monthly, "2027-03-31T12:00"), true);
  assert.equal(matches(monthly, "2027-05-31T12:00"), false);
  assert.equal(matches({ repeat: "weekly", start: "3", month: 12 }, "2026-12-02T12:00"), true);
  const lunar: Partial<CalendarInterval> = { repeat: "monthly", calendar: "lunar", start: "01", month: 6 };
  assert.equal(matches(lunar, "2025-06-25T12:00"), true);
  assert.equal(matches(lunar, "2025-07-25T12:00"), true);
});
