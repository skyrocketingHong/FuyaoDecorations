import type { DecorationSchedule } from "./schedule.js";
import { artworkFrameLayers, packs } from "./pack-data.js";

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

/** Where the perimeter frame of an effect stacks among the frames of one host. */
export type FrameTier = "season" | "solar" | "festival";

const effects = new Map(decorationPacks.flatMap(pack => pack.effects.map(effect => [effect.id, effect] as const)));
const seasonEffects = new Set(["spring-blossoms", "summer-pond", "autumn-leaves", "snowfall"]);
// Reduced motion leaves nothing of these effects, apart from a perimeter frame when they have one.
const motionOnlyEffects = new Set(["snowfall", "santa-flight", "spring-blossoms", "autumn-leaves"]);

export function hasDecoration(id: string): boolean {
  return effects.has(id);
}

/** Seasons frame the host as a backdrop, solar terms come next, festival frames lead. */
export function frameTier(id: string): FrameTier {
  if (seasonEffects.has(id)) return "season";
  return id.startsWith("solar-") ? "solar" : "festival";
}

/** Whether reduced motion leaves out every moving part of the effect. */
export function isMotionOnly(id: string): boolean {
  return motionOnlyEffects.has(id);
}

export function supportsReducedMotion(id: string): boolean {
  return effects.has(id) && (!motionOnlyEffects.has(id) || artworkFrameLayers(id) !== undefined);
}
