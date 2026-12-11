import type { FrameTier } from "./catalog.js";
import type { ArtworkFrameLayers } from "./pack-data.js";

// Side strips first, so the corner clusters of the top and bottom plates cover their tapered ends.
const frameSides = ["left", "right", "bottom", "top"] as const;

/**
 * A horizontal plate is one picture hung twice: from the left edge and from the right edge. Each
 * half fades out towards the middle, so a wide display keeps both ends of the edge in place.
 */
function appendPlate(frame: HTMLElement, src: string, side: "left" | "right" | "bottom" | "top") {
  const doc = frame.ownerDocument;
  for (const half of side === "bottom" || side === "top" ? ["left", "right"] : [""]) {
    const img = doc.createElement("img");
    img.className = half ? `perimeter-${side}-${half}` : `perimeter-${side}`;
    img.alt = "";
    img.draggable = false;
    img.decoding = "async";
    img.src = src;
    frame.append(img);
  }
}

function perimeterStage(root: HTMLElement) {
  const children = root.children as HTMLCollectionOf<HTMLElement>;
  for (const child of children) {
    if (child.classList.contains("fuyao-perimeter-stage")) return child;
  }
  return undefined;
}

/**
 * Append the perimeter plates of one effect below every decoration layer of the module container.
 * The frames of all effects in a container share one stage, so their tiers order them whatever
 * order the effects were mounted in.
 */
export function mountPerimeterFrame(
  root: HTMLElement, id: string, frameLayers: ArtworkFrameLayers, tier: FrameTier,
): HTMLElement {
  const doc = root.ownerDocument;
  let stage = perimeterStage(root);
  if (!stage) {
    stage = doc.createElement("div");
    stage.className = "fuyao-perimeter-stage";
    stage.setAttribute("aria-hidden", "true");
    stage.inert = true;
    root.append(stage);
  }
  const frame = doc.createElement("div");
  frame.className = "fuyao-perimeter-frame";
  frame.dataset.frameTier = tier;
  frame.dataset.frameEffect = id;
  frame.setAttribute("aria-hidden", "true");
  frame.inert = true;
  for (const side of frameSides) {
    const src = frameLayers[side];
    if (src) appendPlate(frame, src, side);
  }
  stage.append(frame);
  return frame;
}

/** Remove one frame, and the shared stage once no effect of the container has a frame left. */
export function unmountPerimeterFrame(frame: HTMLElement) {
  const stage = frame.parentElement;
  frame.remove();
  if (stage?.classList.contains("fuyao-perimeter-stage") && !stage.childElementCount) stage.remove();
}
