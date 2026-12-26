import type { Temporal as TemporalTypes } from "@js-temporal/polyfill";
import { Temporal } from "./calendar.js";
import { memorialEffect } from "./memorial.js";
import { selectDecorationRules, type DecorationRule } from "./schedule.js";

export interface ManualDecorationItem {
  id: string;
  effect: string;
  /** Defaults to true when omitted. */
  enabled?: boolean;
}

export interface DecorationDisplayInput {
  rules?: readonly DecorationRule[];
  /** Defaults to true. When false, no schedule rules produce effects. */
  scheduleEnabled?: boolean;
  /** Array order is the manual priority: index 0 has the highest priority. */
  manualItems?: readonly ManualDecorationItem[];
  /** Defaults to false. When true, manualItems are shown. */
  manualEnabled?: boolean;
}

const manualItemId = /^[\w-]{1,80}$/;
const effectId = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

function isEffectId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 64 && effectId.test(value);
}

/** Keep well-formed items in their given priority order, deduplicating id and effect and defaulting enabled to true. */
export function normalizeManualDecorationItems(value: unknown): ManualDecorationItem[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  const effects = new Set<string>();
  const items: ManualDecorationItem[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const { id, effect, enabled } = entry as Record<string, unknown>;
    if (typeof id !== "string" || !manualItemId.test(id) || ids.has(id) || !isEffectId(effect) || effects.has(effect)) continue;
    ids.add(id);
    effects.add(effect);
    items.push({ id, effect, enabled: typeof enabled === "boolean" ? enabled : true });
  }
  return items;
}

/**
 * Merge manual and schedule display under independent switches. Manual items come first in their
 * priority order, then scheduled effects not already selected; each effect appears at most once.
 */
export function selectDisplayEffects(
  input: DecorationDisplayInput,
  availableEffects: ReadonlySet<string>,
  now: TemporalTypes.PlainDateTime = Temporal.Now.plainDateTimeISO(),
): string[] {
  const effects: string[] = [];
  const selected = new Set<string>();
  const add = (effect: string) => {
    if (!availableEffects.has(effect) || selected.has(effect)) return;
    selected.add(effect);
    effects.push(effect);
  };
  if (input.manualEnabled === true) {
    for (const item of input.manualItems ?? []) {
      if (item && item.enabled !== false && isEffectId(item.effect)) add(item.effect);
    }
  }
  if (input.scheduleEnabled !== false) {
    for (const rule of selectDecorationRules(input.rules ?? [], availableEffects, now)) add(rule.effect);
  }
  return selected.has(memorialEffect) ? [memorialEffect] : effects;
}
