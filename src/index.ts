import { frameTier, hasDecoration, isMotionOnly, supportsReducedMotion } from "./catalog.js";
import { artworkFrameLayers, artworkLayers, artworkSceneLayers, artworkURL, type ArtworkLayers } from "./pack-data.js";
import { startFireworks } from "./fireworks.js";
import { registerMemorialState } from "./memorial.js";
import { allocateDecorationCorners, isOppositeDecorationSide, preferredDecorationCorner, shouldMirrorDecoration, type DecorationCorner } from "./placement.js";
import { mountPerimeterFrame, unmountPerimeterFrame } from "./perimeter.js";
import { createSeasonalScene, isSeasonalEffect } from "./seasonal.js";
import { mountSnowfall } from "./snow.js";

export { hasDecoration, supportsReducedMotion } from "./catalog.js";
export { normalizeManualDecorationItems, selectDisplayEffects } from "./display.js";
export type { DecorationDisplayInput, ManualDecorationItem } from "./display.js";

export interface DecorationHandle {
  setPaused(value: boolean): void;
  /** Re-rank this layer when competing for free corners; settled corner assignments stay in place. */
  setPriority?(priority: number): void;
  destroy(): void;
}

export interface MountOptions {
  /** Optional same-document container for perimeter plates, corner artwork and the pond shore. */
  backgroundHost?: HTMLElement;
  paused?: boolean;
  /** Override the system preference for a host that already observes it. */
  reducedMotion?: boolean;
  /** An alternate trusted URL for this effect's illustration. */
  assetUrl?: string;
  /** Lower values claim free corners first among unassigned layers (default 0, stable on ties). */
  priority?: number;
}

interface CornerLayer {
  preferred: DecorationCorner;
  rank(): number;
  place(corner: DecorationCorner | undefined, sharedRow: boolean): void;
}

const documentLayouts = new WeakMap<Document, {
  layers: Set<CornerLayer>;
  corners: Map<CornerLayer, DecorationCorner>;
}>();

function registerCornerLayer(doc: Document, layer: CornerLayer) {
  const layout = documentLayouts.get(doc) ?? { layers: new Set<CornerLayer>(), corners: new Map<CornerLayer, DecorationCorner>() };
  documentLayouts.set(doc, layout);

  function placeLayers() {
    const ordered = Array.from(layout.layers).sort((left, right) => left.rank() - right.rank());
    const items = ordered.map(key => ({ key, preferred: key.preferred }));
    layout.corners = allocateDecorationCorners(items, layout.corners);
    const occupied = new Set(layout.corners.values());
    const sharedTop = occupied.has("top-left") && occupied.has("top-right");
    const sharedBottom = occupied.has("bottom-left") && occupied.has("bottom-right");
    for (const { key } of items) {
      const corner = layout.corners.get(key);
      const sharedRow = corner !== undefined && (corner.startsWith("top") ? sharedTop : sharedBottom);
      key.place(corner, sharedRow);
    }
  }

  layout.layers.add(layer);
  placeLayers();
  let released = false;
  return {
    refresh() {
      if (!released) placeLayers();
    },
    release() {
      if (released) return;
      released = true;
      if (!layout.layers.delete(layer)) return;
      placeLayers();
      if (layout.layers.size === 0) documentLayouts.delete(doc);
    },
  };
}

function illustration(
  doc: Document,
  id: string,
  src: string,
  layers?: ArtworkLayers,
  sceneLayers?: Readonly<Record<string, string>>,
) {
  if (isSeasonalEffect(id)) {
    const stage = createSeasonalScene(doc, id, src, sceneLayers);
    // Avoid HTML [hidden] on motion layers: Tailwind CSS v4 sets `[hidden] { display: none !important }`
    // inside `@layer base`, which overrides unlayered `display: block` rules in CSS Cascade Layers.
    for (const node of stage.querySelectorAll<HTMLElement>("[hidden]")) node.hidden = false;
    return stage;
  }
  const scene = doc.createElement("div");
  const image = (name: string, url: string) => {
    const img = doc.createElement("img");
    img.className = name;
    img.alt = "";
    img.draggable = false;
    img.src = url;
    scene.append(img);
  };
  if (id.startsWith("solar-")) {
    scene.className = "solar-term-scene";
    image("term-still decoration-illustration", src);
    if (layers) {
      scene.dataset.termViews = "";
      image("term-base", layers.base);
      image("term-detail", layers.detail);
    } else if (!/\.png(?:$|[?#])/i.test(src)) {
      scene.dataset.termViews = "";
      image("term-base", `${src}#svgView(viewBox(360,0,360,155))`);
      image("term-detail", `${src}#svgView(viewBox(720,0,360,155))`);
    }
  } else if (id === "santa-flight") {
    scene.className = "santa-flight";
    image("decoration-illustration", src);
  } else {
    scene.className = "holiday-scene";
    if (layers) {
      scene.dataset.holidayLayers = "";
      image("holiday-still decoration-illustration", src);
      image("holiday-base", layers.base);
      image("holiday-detail decoration-detail", layers.detail);
    } else {
      image("decoration-illustration", src);
      if (id !== "fireworks") image("holiday-detail decoration-detail", src);
    }
  }
  return scene;
}

function backgroundOf(host: HTMLElement, background = host) {
  if (host.ownerDocument !== background.ownerDocument) {
    throw new TypeError("Decoration hosts must share a document");
  }
  return background;
}

/** Append one non-interactive layer. Corner scenes share the document's available corners. */
export function mountDecoration(host: HTMLElement, id: string, options: MountOptions = {}): DecorationHandle {
  return mountLayer(host, backgroundOf(host, options.backgroundHost), id, options).handle;
}

function mountLayer(host: HTMLElement, background: HTMLElement, id: string, options: MountOptions) {
  if (!hasDecoration(id)) throw new RangeError(`Unknown decoration: ${id}`);
  const doc = host.ownerDocument;
  const view = doc.defaultView;
  const media = view?.matchMedia?.("(prefers-reduced-motion: reduce)");
  const forced = view?.matchMedia?.("(forced-colors: active)");
  const layer = doc.createElement("div");
  layer.className = "fuyao-decoration";
  layer.dataset.fuyaoEffect = id;
  layer.dataset.frameTier = frameTier(id);
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  const preferred = preferredDecorationCorner(id);
  // Fireworks share the corner allocator but the live canvas floats above the application.
  const parent = (preferred && id !== "fireworks") || id === "summer-pond" ? background : host;
  parent.append(layer);
  // A foreground festival can soften background frames without duplicating its artwork.
  const tierMarker = parent !== background && layer.dataset.frameTier === "festival"
    ? doc.createElement("template") : undefined;
  if (tierMarker) {
    tierMarker.className = "fuyao-decoration-tier";
    tierMarker.dataset.frameTier = layer.dataset.frameTier;
    background.append(tierMarker);
  }
  const scene = preferred ? doc.createElement("div") : layer;
  if (preferred) {
    scene.className = "fuyao-corner-scene";
    layer.append(scene);
  }
  let paused = options.paused ?? false;
  let priority = options.priority ?? 0;
  let waitingForCorner = preferred !== undefined;
  let motion: DecorationHandle | undefined;
  let frame: HTMLElement | undefined;
  const memorial = registerMemorialState(layer, display);

  function display() {
    const hidden = memorial.update(paused || doc.hidden || waitingForCorner || layer.hidden);
    layer.toggleAttribute("data-paused", hidden);
    tierMarker?.toggleAttribute("data-paused", hidden);
    frame?.toggleAttribute("data-paused", hidden);
    motion?.setPaused(hidden);
  }

  function render() {
    motion?.destroy();
    motion = undefined;
    scene.replaceChildren();
    const reduced = options.reducedMotion ?? media?.matches ?? false;
    layer.toggleAttribute("data-reduced", reduced);
    layer.hidden = !!forced?.matches || (reduced && !supportsReducedMotion(id));
    // The frame outlives a re-render. It leaves with a hidden layer or a destroyed handle.
    if (layer.hidden) {
      if (frame) unmountPerimeterFrame(frame);
      frame = undefined;
      display();
      return;
    }
    const frameLayers = options.assetUrl ? undefined : artworkFrameLayers(id);
    if (frameLayers && !frame) frame = mountPerimeterFrame(background, id, frameLayers, frameTier(id));
    frame?.toggleAttribute("data-reduced", reduced);
    // Under reduced motion an effect that is motion only keeps its plates and nothing else.
    if (!reduced || !isMotionOnly(id)) {
      if (id === "snowfall") {
        // The plates along an edge take over the corner frost that was drawn there.
        const edges = (["top", "bottom"] as const).filter(side => frameLayers?.[side]);
        motion = mountSnowfall(layer, undefined, edges);
      } else {
        if (id === "fireworks" && !reduced) {
          const canvas = doc.createElement("canvas");
          canvas.className = "decoration-fireworks";
          scene.append(canvas);
          const fireworks = startFireworks(canvas);
          if (fireworks) motion = { setPaused: fireworks.pause, destroy: fireworks.stop };
        }
        const url = options.assetUrl ?? artworkURL(id);
        const layers = options.assetUrl ? undefined : artworkLayers(id);
        const sceneLayers = options.assetUrl ? undefined : artworkSceneLayers(id);
        if (url) scene.append(illustration(doc, id, url, layers, sceneLayers));
      }
    }
    display();
  }

  const cornerRegistration = preferred && registerCornerLayer(doc, {
    preferred,
    rank: () => priority,
    place(corner, sharedRow) {
      waitingForCorner = corner === undefined;
      if (corner) {
        const oppositeSide = isOppositeDecorationSide(preferred, corner);
        const mirrored = oppositeSide && !options.assetUrl && shouldMirrorDecoration(id);
        layer.dataset.decorationCorner = corner;
        layer.toggleAttribute("data-decoration-shared-row", sharedRow);
        layer.toggleAttribute("data-decoration-mirrored", mirrored);
        layer.toggleAttribute("data-decoration-side-changed", oppositeSide && !mirrored);
      }
      display();
    },
  });
  render();
  if (options.reducedMotion === undefined) media?.addEventListener("change", render);
  forced?.addEventListener("change", render);
  doc.addEventListener("visibilitychange", display);
  const handle: DecorationHandle = {
    setPaused(value) { paused = value; display(); },
    setPriority(value) {
      if (priority === value) return;
      priority = value;
      cornerRegistration?.refresh();
    },
    destroy() {
      media?.removeEventListener("change", render);
      forced?.removeEventListener("change", render);
      doc.removeEventListener("visibilitychange", display);
      motion?.destroy();
      motion = undefined;
      if (frame) unmountPerimeterFrame(frame);
      frame = undefined;
      tierMarker?.remove();
      layer.remove();
      memorial.release();
      cornerRegistration?.release();
    },
  };
  return { handle, layer };
}

export interface DecorationStageOptions {
  /** Shared by every effect for the lifetime of this stage. Defaults to the foreground host. */
  backgroundHost?: HTMLElement;
  effects?: readonly string[];
  paused?: boolean;
  reducedMotion?: boolean;
}

export interface DecorationStageUpdate {
  effects: readonly string[];
  paused?: boolean;
  reducedMotion?: boolean;
}

export interface DecorationStageHandle {
  update(update: DecorationStageUpdate): void;
  destroy(): void;
}

/** The longest run of layers that already rise in the stacking order keeps its nodes, so only the others move. */
function toMove(positions: readonly number[]): boolean[] {
  const ends: number[] = [];
  const lengths = positions.map(position => {
    let length = 0;
    while (ends[length] !== undefined && ends[length] < position) length += 1;
    ends[length] = position;
    return length;
  });
  const settled = new Set<number>();
  for (let index = positions.length - 1, length = ends.length - 1; index >= 0 && length >= 0; index -= 1) {
    if (lengths[index] === length) { settled.add(index); length -= 1; }
  }
  return positions.map((_, index) => !settled.has(index));
}

/** Reorder `ordered` (all current children of `parent`) among their current slots with minimal moves. */
function reorderSubset(parent: HTMLElement, ordered: readonly HTMLElement[]) {
  if (ordered.length < 2) return;
  const children = Array.from(parent.children);
  const moving = toMove(ordered.map(node => children.indexOf(node)));
  let anchor: Element | null = null;
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    const node = ordered[index];
    if (moving[index] && node.nextSibling !== anchor) parent.insertBefore(node, anchor);
    anchor = node;
  }
}

/**
 * All effects share one perimeter stage, optionally behind the host's content.
 * `effects` is ordered by priority (index 0 highest): layers and same-tier frames follow that
 * order and earlier entries claim free corners first. Surviving effects keep their nodes and handles.
 */
export function mountDecorationStage(host: HTMLElement, options: DecorationStageOptions = {}): DecorationStageHandle {
  const background = backgroundOf(host, options.backgroundHost);
  const entries = new Map<string, ReturnType<typeof mountLayer>>();
  let paused = options.paused ?? false;
  let reducedMotion = options.reducedMotion;
  let destroyed = false;

  function mountMissing(ids: readonly string[]) {
    for (let index = 0; index < ids.length; index += 1) {
      const id = ids[index];
      if (entries.has(id)) continue;
      entries.set(id, mountLayer(host, background, id, { paused, reducedMotion, priority: index }));
    }
  }

  function orderFrames(stage: HTMLElement | null, ids: readonly string[]) {
    if (!stage) return;
    const frames = Array.from(stage.children).filter(
      (node): node is HTMLElement => node.classList.contains("fuyao-perimeter-frame"),
    );
    const frameOf = new Map<string, HTMLElement>();
    for (const frame of frames) frameOf.set(frame.dataset.frameEffect ?? "", frame);
    const byTier = new Map<string, HTMLElement[]>();
    for (const id of ids) {
      const frame = frameOf.get(id);
      if (!frame) continue;
      const tier = frame.dataset.frameTier ?? "";
      const group = byTier.get(tier) ?? [];
      group.push(frame);
      byTier.set(tier, group);
    }
    for (const group of byTier.values()) reorderSubset(stage, group);
  }

  function apply(update: DecorationStageUpdate) {
    if (destroyed) return;
    const nextPaused = "paused" in update ? update.paused ?? false : paused;
    const nextReducedMotion = "reducedMotion" in update ? update.reducedMotion : reducedMotion;
    if (nextReducedMotion !== reducedMotion) {
      for (const entry of entries.values()) entry.handle.destroy();
      entries.clear();
      reducedMotion = nextReducedMotion;
    }
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const id of update.effects) {
      if (seen.has(id) || !hasDecoration(id)) continue;
      seen.add(id);
      ids.push(id);
    }
    for (const [id, entry] of entries) {
      if (!seen.has(id)) {
        entry.handle.destroy();
        entries.delete(id);
      } else if (nextPaused !== paused) {
        entry.handle.setPaused(nextPaused);
      }
    }
    paused = nextPaused;
    mountMissing(ids);
    for (let index = 0; index < ids.length; index += 1) {
      entries.get(ids[index])?.handle.setPriority?.(index);
    }
    const orderedLayers = ids.flatMap(id => entries.get(id)?.layer ?? []);
    for (const parent of new Set([host, background])) {
      reorderSubset(parent, orderedLayers.filter(layer => layer.parentElement === parent));
    }
    const stage = Array.from(background.children).find(
      (node): node is HTMLElement => node.classList.contains("fuyao-perimeter-stage"),
    ) ?? null;
    if (stage) {
      const children = Array.from(background.children);
      const stageIndex = children.indexOf(stage);
      if (children.slice(stageIndex + 1).some(node => node.classList.contains("fuyao-decoration"))) background.append(stage);
    }
    orderFrames(stage, ids);
  }

  apply({ effects: options.effects ?? [], paused, reducedMotion });
  return {
    update: apply,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const entry of entries.values()) entry.handle.destroy();
      entries.clear();
    },
  };
}
