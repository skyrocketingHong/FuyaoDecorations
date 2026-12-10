import { frameTier, hasDecoration, isMotionOnly, supportsReducedMotion } from "./catalog.js";
import { artworkFrameLayers, artworkLayers, artworkSceneLayers, artworkURL, type ArtworkLayers } from "./pack-data.js";
import { startFireworks } from "./fireworks.js";
import { allocateDecorationCorners, isOppositeDecorationSide, preferredDecorationCorner, shouldMirrorDecoration, type DecorationCorner } from "./placement.js";
import { mountPerimeterFrame, unmountPerimeterFrame } from "./perimeter.js";
import { createSeasonalScene, isSeasonalEffect } from "./seasonal.js";
import { mountSnowfall } from "./snow.js";

export { hasDecoration, supportsReducedMotion } from "./catalog.js";

export interface DecorationHandle {
  setPaused(value: boolean): void;
  destroy(): void;
}

export interface MountOptions {
  paused?: boolean;
  /** Override the system preference for a host that already observes it. */
  reducedMotion?: boolean;
  /** An alternate trusted URL for this effect's illustration. */
  assetUrl?: string;
}

interface CornerLayer {
  preferred: DecorationCorner;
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
    const items = Array.from(layout.layers, key => ({ key, preferred: key.preferred }));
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
  return () => {
    if (!layout.layers.delete(layer)) return;
    placeLayers();
    if (layout.layers.size === 0) documentLayouts.delete(doc);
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

/** Append one non-interactive layer. Corner scenes share the document's available corners. */
export function mountDecoration(host: HTMLElement, id: string, options: MountOptions = {}): DecorationHandle {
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
  host.append(layer);
  const preferred = preferredDecorationCorner(id);
  const scene = preferred ? doc.createElement("div") : layer;
  if (preferred) {
    scene.className = "fuyao-corner-scene";
    layer.append(scene);
  }
  let paused = options.paused ?? false;
  let waitingForCorner = preferred !== undefined;
  let motion: DecorationHandle | undefined;
  let frame: HTMLElement | undefined;

  function display() {
    const hidden = paused || doc.hidden || waitingForCorner;
    layer.toggleAttribute("data-paused", hidden);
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
      return;
    }
    const frameLayers = options.assetUrl ? undefined : artworkFrameLayers(id);
    if (frameLayers && !frame) frame = mountPerimeterFrame(host, id, frameLayers, frameTier(id));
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

  const releaseCorner = preferred && registerCornerLayer(doc, {
    preferred,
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
  return {
    setPaused(value) { paused = value; display(); },
    destroy() {
      media?.removeEventListener("change", render);
      forced?.removeEventListener("change", render);
      doc.removeEventListener("visibilitychange", display);
      motion?.destroy();
      motion = undefined;
      if (frame) unmountPerimeterFrame(frame);
      layer.remove();
      releaseCorner?.();
    },
  };
}
