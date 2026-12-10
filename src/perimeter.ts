import type { FrameTier } from "./catalog.js";
import type { ArtworkFrameLayers } from "./pack-data.js";

// Side strips first, so the corner clusters of the top and bottom plates cover their tapered ends.
const frameSides = ["left", "right", "bottom", "top"] as const;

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
    if (!src) continue;
    const img = doc.createElement("img");
    img.className = `perimeter-${side}`;
    img.alt = "";
    img.draggable = false;
    img.decoding = "async";
    img.src = src;
    frame.append(img);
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
