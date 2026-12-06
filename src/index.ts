import { hasDecoration, supportsReducedMotion } from "./catalog.js";
import { artworkURL } from "./pack-data.js";
import { startFireworks } from "./fireworks.js";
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

function illustration(doc: Document, id: string, src: string) {
  if (isSeasonalEffect(id)) return createSeasonalScene(doc, id, src);
  const scene = doc.createElement("div");
  const image = (name: string, url: string, hidden = false) => {
    const img = doc.createElement("img");
    img.className = name;
    img.alt = "";
    img.draggable = false;
    img.hidden = hidden;
    img.src = url;
    scene.append(img);
  };
  if (id.startsWith("solar-")) {
    scene.className = "solar-term-scene";
    scene.dataset.termViews = "";
    image("term-still decoration-illustration", src);
    image("term-base", `${src}#svgView(viewBox(360,0,360,155))`, true);
    image("term-detail", `${src}#svgView(viewBox(720,0,360,155))`, true);
  } else if (id === "santa-flight") {
    scene.className = "santa-flight";
    image("decoration-illustration", src);
  } else {
    scene.className = "holiday-scene";
    image("decoration-illustration", src);
    if (id !== "fireworks") image("holiday-detail decoration-detail", src, true);
  }
  return scene;
}

/** Append one non-interactive layer. Successive mounts in the same host follow document order. */
export function mountDecoration(host: HTMLElement, id: string, options: MountOptions = {}): DecorationHandle {
  if (!hasDecoration(id)) throw new RangeError(`Unknown decoration: ${id}`);
  const doc = host.ownerDocument;
  const view = doc.defaultView;
  const media = view?.matchMedia?.("(prefers-reduced-motion: reduce)");
  const forced = view?.matchMedia?.("(forced-colors: active)");
  const layer = doc.createElement("div");
  layer.className = "fuyao-decoration";
  layer.dataset.fuyaoEffect = id;
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  host.append(layer);
  let paused = options.paused ?? false;
  let motion: DecorationHandle | undefined;

  function display() {
    const hidden = paused || doc.hidden;
    layer.toggleAttribute("data-paused", hidden);
    motion?.setPaused(hidden);
  }

  function render() {
    motion?.destroy();
    motion = undefined;
    layer.replaceChildren();
    const reduced = options.reducedMotion ?? media?.matches ?? false;
    layer.toggleAttribute("data-reduced", reduced);
    layer.hidden = !!forced?.matches || (reduced && !supportsReducedMotion(id));
    if (layer.hidden) return;
    if (id === "snowfall") {
      motion = mountSnowfall(layer);
    } else {
      if (id === "fireworks" && !reduced) {
        const canvas = doc.createElement("canvas");
        canvas.className = "decoration-fireworks";
        layer.append(canvas);
        const fireworks = startFireworks(canvas);
        if (fireworks) motion = { setPaused: fireworks.pause, destroy: fireworks.stop };
      }
      const url = options.assetUrl ?? artworkURL(id);
      if (url) layer.append(illustration(doc, id, url));
    }
    display();
  }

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
      layer.remove();
    },
  };
}
