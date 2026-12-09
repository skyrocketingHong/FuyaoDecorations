/**
 * Messages that a trusted host sends to an effect frame: the pointer positions it has already
 * filtered and the pause state. The frame never sends anything back.
 */
export type HostPointer = {
  type: "decoration-pointer";
  phase: "down" | "move" | "up" | "cancel";
  x: number;
  y: number;
  pointerId: number;
  buttons: number;
};

export type HostPause = { type: "decoration-pause"; paused: boolean };

export type HostMessage = HostPointer | HostPause;

/**
 * ASVS 3.5.5: only the direct parent window may steer the frame, and only a well-formed
 * message is accepted. Anything else is discarded before it reaches an effect.
 */
export function readHostMessage(event: MessageEvent<unknown>, parent: unknown): HostMessage | undefined {
  if (event.source !== parent) return;
  const data: unknown = event.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return;
  const fields = data as Record<string, unknown>;
  const names = Object.keys(fields);
  if (fields.type === "decoration-pause") {
    return names.length === 2 && typeof fields.paused === "boolean" ? { type: fields.type, paused: fields.paused } : undefined;
  }
  if (fields.type !== "decoration-pointer" || names.length !== 6) return;
  const { phase, x, y, pointerId, buttons } = fields;
  if (phase !== "down" && phase !== "move" && phase !== "up" && phase !== "cancel") return;
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return;
  if (!Number.isSafeInteger(pointerId) || (pointerId as number) < 0) return;
  if (!Number.isInteger(buttons) || (buttons as number) < 0 || (buttons as number) > 31) return;
  return { type: "decoration-pointer", phase, x, y, pointerId: pointerId as number, buttons: buttons as number };
}

export { interactiveTargets } from "./snow.js";
