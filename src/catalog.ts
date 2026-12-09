import type { DecorationSchedule } from "./schedule.js";
import { packs } from "./pack-data.js";

export interface DecorationPreset {
  id: string;
  label: string;
  schedule: DecorationSchedule;
  default?: boolean;
}

export interface DecorationEffect {
  id: string;
  label: string;
  illustration?: boolean;
  presentation?: "snow" | "fireworks" | "grayscale";
  /** The effect ships a frame entry script at dist/frames/<id>.js. */
  script?: boolean;
  presets?: readonly DecorationPreset[];
}

export interface DecorationPack {
  id: string;
  effects: readonly DecorationEffect[];
}

export const decorationPacks: readonly DecorationPack[] = packs;

const effects = new Map(decorationPacks.flatMap(pack => pack.effects.map(effect => [effect.id, effect] as const)));

export function hasDecoration(id: string): boolean {
  return effects.has(id);
}

export function supportsReducedMotion(id: string): boolean {
  return effects.has(id) && !["snowfall", "santa-flight", "spring-blossoms", "autumn-leaves"].includes(id);
}
