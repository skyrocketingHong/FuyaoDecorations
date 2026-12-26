const radians = Math.PI / 180;
export const snowbankHeight = 28;
/** Elements that keep their own pointer input. A drag never starts on them. */
export const interactiveTargets = [
  "button", "a", "input", "textarea", "select", "label", "summary", "iframe", "canvas", "video",
  "[tabindex]:not([tabindex='-1'])", "[draggable=true]", "[contenteditable]:not([contenteditable=false])",
  ...["button", "link", "checkbox", "radio", "switch", "slider", "spinbutton", "combobox", "menuitem", "option",
    "tab", "textbox", "treeitem", "gridcell", "dialog"].map(role => `[role=${role}]`),
].join(",");

export type SnowKind = "dust" | "needle" | "dendrite" | "plate";

export type SnowParticle = {
  kind: SnowKind;
  arm: string;
  diameter: number;
  sheen?: { angle: number; duration: number; delay: number };
  /** Average pixels per second at the 720px reference height. */
  speed: number;
  ink: number;
  weight: number;
  bounce: number;
};

function random(min: number, max: number) {
  return min + Math.random() * (max - min);
}

// Home Assistant's ha-snowflakes covers 130vh in four equal time intervals.
// The two top offsets (-10% of 100vh and 110vh) put its -10..120vh translation at -31..99vh.
// Anchor the same displacements to our snowbank to keep the visible changes of speed aligned.
const fallStops = [
  { distance: 0, drift: 0 },
  { distance: .4, drift: 10 },
  { distance: .7, drift: -10 },
  { distance: .95, drift: 10 },
  { distance: 1.3, drift: 0 },
] as const;
const fallSpan = fallStops[fallStops.length - 1].distance;
const referenceTravel = 720 * fallSpan;

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Scale particle, snowbank and corner-frost sizes proportionally for the displayed viewport. */
export function snowfieldScale(width: number, height: number) {
  if (width <= 0 || height <= 0) return 1;
  const span = Math.sqrt(width * height);
  const ratio = span / Math.sqrt(1280 * 720);
  return +Math.max(.85, Math.min(2.4, .28 + .72 * ratio ** 1.15)).toFixed(3);
}

export function makeCrystal(kind?: SnowKind): SnowParticle {
  const chosen: SnowKind = kind ?? (() => {
    const roll = Math.random();
    if (roll < .62) return "dust";
    if (roll < .75) return "needle";
    if (roll < .88) return "dendrite";
    return "plate";
  })();
  if (chosen === "dust") {
    const diameter = 4.2 + 5.2 * Math.random() ** 1.3;
    const depth = Math.min(1, (diameter - 4.2) / 5.2);
    const duration = diameter >= 6.8 ? random(5.0, 8.8) : 0;
    const sheen = duration > 0 ? {
      angle: Math.floor(random(0, 6)) * 60,
      duration,
      delay: -random(0, duration),
    } : undefined;
    return {
      kind: "dust",
      arm: "",
      diameter,
      sheen,
      speed: referenceTravel / random(8, 16),
      ink: .62 + .36 * Math.sqrt(depth),
      weight: 0,
      bounce: 4.5 + (1 - depth * .3) * 5.2 + random(0, 1.8),
    };
  }
  const diameter = 11.5 + 13.0 * Math.random() ** 1.45;
  const needle = chosen === "needle";
  const plate = chosen === "plate";
  // Two to four fine tiers stay crisp across desktop and large displays; larger dendrites keep secondary forks.
  const tiers = needle ? 2 : plate ? 2 : diameter < 16 ? 3 : 4;
  const tip = needle ? 10.6 : 10;
  let arm = `M0 0L-.21 -3.4L0 -${tip}L.21 -3.4Z`;
  for (let i = 0; i < tiers; i++) {
    const y = -(2.6 + i * (5.9 / tiers));
    const span = (needle ? random(1.25, 2.2) : random(1.9, 2.85)) * (1 - i / tiers * .32);
    const lift = span * (needle ? 1.05 : .82);
    for (const side of [-1, 1]) {
      arm += `M0 ${y.toFixed(2)}l${(side * span).toFixed(2)} -${lift.toFixed(2)}`;
      if (chosen === "dendrite" && diameter >= 16 && i < 2) {
        arm += `M${(side * span * .62).toFixed(2)} ${(y - lift * .62).toFixed(2)}l${(side * .18).toFixed(2)} -1.18`;
      }
    }
  }
  if (plate) arm += "M0 -4.8L1.34 -7.5L0 -10L-1.34 -7.5ZM0 0L.92 -1.58H-.92Z";
  const depth = Math.min(1, (diameter - 11.5) / 13.0);
  const duration = diameter >= 15.5 ? random(5.4, 9.6) : 0;
  const sheen = duration > 0 ? {
    angle: Math.floor(random(0, 6)) * 60,
    duration,
    delay: -random(0, duration),
  } : undefined;
  return {
    kind: chosen,
    arm,
    diameter,
    sheen,
    speed: referenceTravel / random(8, 16),
    ink: .64 + .34 * Math.sqrt(depth),
    weight: needle ? .82 : plate ? .66 : .74,
    bounce: 4.0 + (1 - depth * .35) * 4.8 + random(0, 1.5),
  };
}

export function makeSnowfield(width: number): SnowParticle[] {
  const count = Math.max(36, Math.min(108, Math.round(width / 16)));
  const crystalCount = Math.max(12, Math.round(count * .36));
  const dustCount = count - crystalCount;
  const crystalKinds: readonly SnowKind[] = ["needle", "dendrite", "plate"];
  const field: SnowParticle[] = [];
  for (let i = 0; i < dustCount; i++) field.push(makeCrystal("dust"));
  for (let i = 0; i < crystalCount; i++) field.push(makeCrystal(crystalKinds[i % 3]));
  return field;
}

// Smooth 1D multi-octave value noise for organic powdery snowbank profiles.
function makeDriftNoise(seed: number) {
  const rand = seeded(seed);
  const table = Array.from({ length: 256 }, () => rand() * 2 - 1);
  const sample = (x: number) => {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    const a = table[((i % 256) + 256) % 256];
    const b = table[(((i + 1) % 256) + 256) % 256];
    return a + (b - a) * u;
  };
  return (location: number) =>
    sample(location * 9.5 + 1.3) * 2.15 +
    sample(location * 24.0 + 17.1) * 1.55 +
    sample(location * 52.0 + 53.7) * 1.05 +
    sample(location * 112.0 + 109.2) * .62;
}

function makeBankCapacities(segments: number, seed: number) {
  const drift = makeDriftNoise(seed);
  return Array.from({ length: segments }, (_, i) => {
    const location = i / Math.max(1, segments - 1);
    const edge = Math.max(0, 1 - Math.min(location, 1 - location) / .07);
    return Math.max(5.2, Math.min(16.0, 9.5 + drift(location) + 2.0 * edge ** 1.7));
  });
}

function snowbankSegment(levels: readonly number[], i: number) {
  const end = levels.length - 1;
  const step = 360 / end;
  const y = snowbankHeight - levels[i];
  if (i === end) return ` Q360 ${y.toFixed(2)} 360 ${y.toFixed(2)}`;
  const nextY = snowbankHeight - levels[i + 1];
  return ` Q${(i * step).toFixed(2)} ${y.toFixed(2)} ${((i + .5) * step).toFixed(2)} ${((y + nextY) / 2).toFixed(2)}`;
}

export type SnowPointer = { clientX: number; clientY: number; pointerId: number };

/**
 * A host that filters pointer input itself provides this sink in place of the document listeners.
 * Only mouse presses that start away from interactive targets may reach it.
 */
export type SnowPointerSink = {
  press?(point: SnowPointer): void;
  drag?(point: SnowPointer & { buttons: number }): void;
  release?(pointerId: number): void;
  cancel?(): void;
};

export function startSnowfall(
  layer: HTMLDivElement, ridge: SVGPathElement, crystals: readonly SnowParticle[],
  sink?: SnowPointerSink,
) {
  const doc = layer.ownerDocument;
  const view = doc.defaultView;
  if (!view) return;
  const particles = Array.from(layer.querySelectorAll<SVGSVGElement>(".platform-snow-crystal"));
  const crest = ridge.ownerSVGElement?.querySelector<SVGPathElement>(".platform-snowbank-crest") ?? null;
  const bankSeed = Math.floor(random(1, 2147483647));

  let currentWidth = layer.clientWidth;
  let currentHeight = layer.clientHeight;
  let scale = snowfieldScale(currentWidth, currentHeight);
  const applyScale = () => {
    layer.style?.setProperty?.("--snow-scale", String(scale));
    particles.forEach((flake, index) => {
      const size = +(crystals[index].diameter * scale).toFixed(2);
      flake.setAttribute?.("width", String(size));
      flake.setAttribute?.("height", String(size));
    });
  };
  applyScale();

  const segmentCountFor = (width: number) => Math.max(52, Math.min(240, Math.round(width / 6.5) + 1));
  let bankSegments = segmentCountFor(currentWidth);
  let capacities = makeBankCapacities(bankSegments, bankSeed);
  // Start with a delicate natural powdery snow drift (~78% of mature height) so the organic ridge reads immediately,
  // while falling snowflakes continue building subtle bumps up to capacity.
  let levels = capacities.map(cap => cap * .78);
  let curves = levels.map((_, i) => snowbankSegment(levels, i));
  let bankFrame: number | undefined;
  const paintBank = () => {
    bankFrame = undefined;
    const path = (snowbankHeight - levels[0]).toFixed(2) + curves.join("");
    ridge.setAttribute("d", `M0 ${snowbankHeight} V${path} V${snowbankHeight} Z`);
    if (crest) crest.setAttribute("d", `M0 ${path}`);
  };
  const cancelBankFrame = () => {
    if (bankFrame !== undefined) view.cancelAnimationFrame(bankFrame);
    bankFrame = undefined;
  };
  paintBank();
  layer.toggleAttribute("data-snow-accumulated", true);

  let paused = false;
  const bankIndex = (x: number, width = currentWidth) =>
    Math.max(0, Math.min(bankSegments - 1, Math.round(x / Math.max(1, width) * (bankSegments - 1))));
  const bankSurface = (index: number) => levels[index] * scale;
  const deposit = (index: number, diameter: number, factor = 1) => {
    const depth = (.55 + diameter / 26) * factor;
    const weights = [1, .72, .36, .12];
    const first = Math.max(0, index - 3), last = Math.min(levels.length - 1, index + 3);
    for (let i = first; i <= last; i++) {
      const weight = weights[Math.abs(i - index)];
      levels[i] += depth * weight * (1 - levels[i] / capacities[i]);
    }
    // A segment ends halfway to the next level. Include the one just before the deposit.
    // Physics sees every landing immediately, while the two SVG paths share one write per frame.
    let changed = false;
    for (let i = Math.max(0, first - 1); i <= last; i++) {
      const segment = snowbankSegment(levels, i);
      if (curves[i] === segment) continue;
      curves[i] = segment;
      changed = true;
    }
    if (changed && bankFrame === undefined) bankFrame = view.requestAnimationFrame(paintBank);
  };
  const syncBank = () => {
    if (bankFrame !== undefined && (paused || doc.hidden)) {
      cancelBankFrame();
      paintBank();
    }
    layer.toggleAttribute("data-snow-paused", Boolean(paused || doc.hidden));
    for (const node of crest ? [ridge, crest] : [ridge]) {
      for (const transition of node.getAnimations?.() ?? []) {
        if (paused || doc.hidden) transition.pause(); else transition.play();
      }
    }
  };
  syncBank();

  const remapBank = (width: number) => {
    const nextSegments = segmentCountFor(width);
    const nextCapacities = makeBankCapacities(nextSegments, bankSeed);
    const prevLast = Math.max(1, levels.length - 1);
    const nextLast = Math.max(1, nextSegments - 1);
    const nextLevels = nextCapacities.map((cap, i) => {
      const pos = (i / nextLast) * prevLast;
      const lo = Math.floor(pos);
      const hi = Math.min(prevLast, lo + 1);
      const t = pos - lo;
      const fillRatio = (levels[lo] / capacities[lo]) * (1 - t) + (levels[hi] / capacities[hi]) * t;
      return Math.min(cap, cap * fillRatio);
    });
    bankSegments = nextSegments;
    capacities = nextCapacities;
    levels = nextLevels;
    cancelBankFrame();
    curves = levels.map((_, i) => snowbankSegment(levels, i));
    paintBank();
  };

  if (typeof view.Element.prototype.animate !== "function") {
    layer.dataset.snowFallback = "";
    const onLanded = (event: AnimationEvent) => {
      if (paused || doc.hidden) return;
      const index = particles.indexOf(event.target as SVGSVGElement);
      if (index >= 0) {
        const width = layer.clientWidth;
        const lane = parseFloat(particles[index].style.left) / 100 * width;
        const landing = bankIndex(lane + crystals[index].diameter * scale / 2, width);
        deposit(landing, crystals[index].diameter);
        particles[index].style.setProperty("--snow-depth", `${bankSurface(landing)}px`);
      }
    };
    const sync = () => {
      syncBank();
      for (const flake of particles) flake.style.animationPlayState = paused || doc.hidden ? "paused" : "running";
    };
    particles.forEach((flake, index) => {
      flake.style.left = `${random(0, 98)}%`;
      const duration = referenceTravel / crystals[index].speed;
      // The last 6% of the CSS loop is reserved for settling on the bank.
      flake.style.animationDuration = `${duration / .94}s`;
      flake.style.animationDelay = `${random(0, 8)}s`;
      flake.style.setProperty("--snow-angle", `${random(-360, 360)}deg`);
    });
    sync();
    layer.addEventListener("animationiteration", onLanded);
    doc.addEventListener("visibilitychange", sync);
    return { stop() {
      cancelBankFrame();
      delete layer.dataset.snowFallback;
      layer.removeEventListener("animationiteration", onLanded);
      doc.removeEventListener("visibilitychange", sync);
    }, setPaused(value: boolean) { paused = value; sync(); } };
  }

  const animations = new Map<SVGSVGElement, Animation>();
  const settling = new Set<SVGSVGElement>();
  let drag: { index: number; pointerId: number; offsetX: number; offsetY: number; angle: number; x: number; y: number } | undefined;
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;

  function animate(flake: SVGSVGElement, frames: Keyframe[], duration: number, finished: () => void, delay = 0) {
    const previous = animations.get(flake);
    if (previous) { previous.onfinish = null; previous.cancel(); }
    const animation = flake.animate(frames, { duration, delay, fill: "both" });
    animations.set(flake, animation);
    if (paused || doc.hidden) animation.pause();
    animation.onfinish = finished;
  }

  const fall = (index: number, from?: { x: number; y: number; angle: number }, delay = 0) => {
    const flake = particles[index];
    const { kind, diameter: baseDiameter, speed, bounce: baseBounce } = crystals[index];
    const isDust = kind === "dust";
    const diameter = baseDiameter * scale;
    const bounce = baseBounce * scale;
    const width = Math.max(1, currentWidth);
    const height = Math.max(1, currentHeight);
    const tipFactor = isDust ? .76 : .88;
    const x = from?.x ?? random(0, Math.max(0, width - diameter));
    const angle = from?.angle ?? random(-360, 360);
    const endX = Math.max(-diameter * .35, Math.min(width - diameter * .65, x));
    const drift = endX - x;
    const landing = bankIndex(endX + diameter / 2);
    // Place the crystal tips or snow dust edge right onto the snowbank crest.
    const floor = height - bankSurface(landing) - tipFactor * diameter;
    // A release starts exactly at the pointer. Shorten time, sway and spin together for the remaining drop.
    const fraction = from ? Math.max(0, (floor - from.y) / (height * fallSpan)) : 1;
    const startY = from?.y ?? floor - height * fallSpan;
    const tilt = 100 * fraction;
    const duration = Math.max(60, 1000 * referenceTravel / speed * fraction);
    const keys: Keyframe[] = fallStops.map(({ distance, drift: sway }, i) => {
      const offset = i / (fallStops.length - 1);
      const nextX = x + drift * offset + sway * fraction;
      const nextY = startY + distance * height * fraction;
      const nextAngle = angle + tilt * offset;
      return { offset, transform: `translate3d(${nextX.toFixed(2)}px,${nextY.toFixed(2)}px,0) rotate(${nextAngle.toFixed(1)}deg)` };
    });
    animate(flake, keys, duration, () => {
      const endY = Math.max(startY, floor), rotation = angle + tilt;
      const viewHeight = Math.max(1, currentHeight);
      const viewWidth = Math.max(1, currentWidth);
      const contact = bankIndex(endX + diameter / 2);
      // A resized viewport may put the surface below the original landing point.
      if (endY + 1 < viewHeight - bankSurface(contact) - tipFactor * diameter) {
        fall(index, { x: endX, y: endY, angle: rotation });
        return;
      }
      settling.add(flake);
      deposit(contact, baseDiameter);

      // Only a portion (~38%) of landing snowflakes do a crisp, low parabolic hop and fade during the arc;
      // the rest gently melt straight into the snowbank.
      const shouldBounce = Math.random() < .38;
      if (!shouldBounce) {
        const settleFrame = (fraction: number, s: number) =>
          `translate3d(${(endX + drift * .05 * fraction).toFixed(2)}px,${(endY + diameter * .28 * fraction).toFixed(2)}px,0) rotate(${(rotation + tilt * .10 * fraction).toFixed(1)}deg) scale(${s})`;
        animate(flake, [
          { transform: keys[keys.length - 1].transform, opacity: 1, easing: "ease-out" },
          { offset: .45, transform: settleFrame(.68, .88), opacity: .62, easing: "ease-in-out" },
          { transform: settleFrame(1, .68), opacity: 0 },
        ], Math.round(360 + baseDiameter * 5), () => {
          settling.delete(flake);
          fall(index);
        });
        return;
      }

      const hopHeight = Math.min(viewHeight * .08, bounce * random(.80, 1.18));
      const hopDir = Math.random() < .5 ? -1 : 1;
      const hopDx = hopDir * random(6, 18) * scale;
      const hopEndX = Math.max(0, Math.min(viewWidth - diameter, endX + hopDx));
      const hopContact = bankIndex(hopEndX + diameter / 2);
      const hopEndY = viewHeight - bankSurface(hopContact) - tipFactor * diameter;
      const hopSpin = hopDir * random(12, 28);
      const steps = 10;
      const bounceFrames: Keyframe[] = [{ transform: keys[keys.length - 1].transform, opacity: 1 }];
      for (let step = 1; step <= steps; step++) {
        const u = step / steps;
        // Crisp ballistic parabola (4u(1-u)) with progressive powder fade-out across the arc.
        const arc = 4 * u * (1 - u);
        const bx = endX + (hopEndX - endX) * u;
        const by = endY + (hopEndY - endY) * u - hopHeight * arc + diameter * .18 * u * u;
        const br = rotation + hopSpin * u;
        const bs = 1 - .36 * (u ** 1.35);
        const op = step === steps ? 0 : +(1 - u ** 1.65).toFixed(3);
        bounceFrames.push({
          offset: +u.toFixed(3),
          transform: `translate3d(${bx.toFixed(2)}px,${by.toFixed(2)}px,0) rotate(${br.toFixed(1)}deg) scale(${bs.toFixed(3)})`,
          opacity: op,
        });
      }
      const bounceDuration = Math.round(470 + hopHeight * 14 + baseDiameter * 4);
      animate(flake, bounceFrames, bounceDuration, () => {
        settling.delete(flake);
        fall(index);
      });
    }, delay);
  };

  const launchAll = (initial = false) => {
    settling.clear();
    particles.forEach((flake, index) => {
      flake.style?.removeProperty?.("transform");
      // On resize, refill the viewport immediately rather than replaying the initial stagger.
      const delay = initial ? random(0, 8000) : -random(0, 1000 * referenceTravel / crystals[index].speed);
      fall(index, undefined, delay);
    });
  };
  launchAll(true);

  const release = () => {
    if (!drag) return;
    const from = drag;
    drag = undefined;
    particles[from.index].style.removeProperty("transform");
    fall(from.index, from);
  };

  // Fade snowflakes smoothly while container dimensions change, rescale and fade back in once settled.
  let resizeWidth = currentWidth, resizeHeight = currentHeight;
  const handleResize = () => {
    const nextW = layer.clientWidth;
    const nextH = layer.clientHeight;
    if (nextW <= 0 || nextH <= 0) return;
    currentWidth = nextW;
    currentHeight = nextH;
    if (Math.abs(nextW - resizeWidth) < 4 && Math.abs(nextH - resizeHeight) < 4) return;
    resizeWidth = nextW;
    resizeHeight = nextH;
    release();
    layer.toggleAttribute("data-snow-resizing", true);
    if (resizeTimer !== undefined) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = undefined;
      scale = snowfieldScale(currentWidth, currentHeight);
      applyScale();
      remapBank(currentWidth);
      launchAll();
      layer.toggleAttribute("data-snow-resizing", false);
    }, 280);
  };
  let resizeObserver: ResizeObserver | undefined;
  if (typeof view.ResizeObserver === "function") {
    resizeObserver = new view.ResizeObserver(handleResize);
    resizeObserver.observe(layer);
  } else {
    view.addEventListener("resize", handleResize);
  }

  const press = ({ clientX, clientY, pointerId }: SnowPointer) => {
    if (paused || doc.hidden || drag || layer.hasAttribute?.("data-snow-resizing")) return;
    for (let index = particles.length - 1; index >= 0; index--) {
      const flake = particles[index];
      if (settling.has(flake)) continue;
      const box = flake.getBoundingClientRect();
      if (box.width === 0 || clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) continue;
      const transform = new view.DOMMatrixReadOnly(view.getComputedStyle(flake).transform);
      const angle = Math.atan2(transform.b, transform.a) / radians;
      const x = transform.e, y = transform.f;
      flake.style.transform = transform.toString();
      const animation = animations.get(flake);
      if (animation) {
        animation.onfinish = null;
        animation.cancel();
        animations.delete(flake);
      }
      drag = { index, pointerId, offsetX: clientX - x, offsetY: clientY - y, angle, x, y };
      return;
    }
  };
  const dragTo = ({ clientX, clientY, pointerId, buttons }: SnowPointer & { buttons: number }) => {
    if (!drag || drag.pointerId !== pointerId) return;
    if (!(buttons & 1)) { release(); return; }
    drag.x = clientX - drag.offsetX;
    drag.y = clientY - drag.offsetY;
    particles[drag.index].style.transform = `translate3d(${drag.x}px,${drag.y}px,0) rotate(${drag.angle}deg)`;
  };
  const drop = (pointerId: number) => { if (pointerId === drag?.pointerId) release(); };
  const down = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || !event.isPrimary ||
        !(event.target instanceof view.Element) || event.target.closest(interactiveTargets)) return;
    press(event);
  };
  const move = (event: PointerEvent) => dragTo(event);
  const end = (event: PointerEvent) => drop(event.pointerId);
  const syncVisibility = () => {
    syncBank();
    if (paused || doc.hidden) release();
    for (const animation of animations.values()) {
      if (paused || doc.hidden) animation.pause();
      else animation.play();
    }
  };
  doc.addEventListener("visibilitychange", syncVisibility);
  view.addEventListener("blur", release);
  // A sink replaces the document listeners: the host has already filtered the pointer input.
  const unlisten = sink ? () => {
    delete sink.press; delete sink.drag; delete sink.release; delete sink.cancel;
  } : () => {
    doc.removeEventListener("pointerdown", down);
    doc.removeEventListener("pointermove", move);
    doc.removeEventListener("pointerup", end);
    doc.removeEventListener("pointercancel", end);
  };
  if (sink) Object.assign(sink, { press, drag: dragTo, release: drop, cancel: release });
  else {
    doc.addEventListener("pointerdown", down, { passive: true });
    doc.addEventListener("pointermove", move, { passive: true });
    doc.addEventListener("pointerup", end, { passive: true });
    doc.addEventListener("pointercancel", end, { passive: true });
  }
  const stop = () => {
    cancelBankFrame();
    if (resizeTimer !== undefined) clearTimeout(resizeTimer);
    if (resizeObserver) resizeObserver.disconnect();
    else view.removeEventListener("resize", handleResize);
    layer.toggleAttribute("data-snow-resizing", false);
    doc.removeEventListener("visibilitychange", syncVisibility);
    view.removeEventListener("blur", release);
    unlisten();
    for (const animation of animations.values()) {
      animation.onfinish = null;
      animation.cancel();
    }
  };
  return { stop, setPaused(value: boolean) {
    if (value === paused) return;
    paused = value;
    syncVisibility();
  } };
}

type SvgFactory = <T extends keyof SVGElementTagNameMap>(name: T, attributes: Record<string, string | number>) => SVGElementTagNameMap[T];

function buildCornerFrost(
  svg: SvgFactory, prefix: string,
  corner: "top-left" | "top-right" | "bottom-left" | "bottom-right",
  seed: number, density: number,
) {
  const rand = seeded(seed);
  const w = 260, h = 156;
  const root = svg("svg", {
    class: `platform-frost platform-frost-${corner}`,
    viewBox: `0 0 ${w} ${h}`,
    "aria-hidden": "true",
  });
  const defs = svg("defs", {});
  const maskId = `${prefix}-${corner}-mask`;
  const mistId = `${prefix}-${corner}-mist`;
  const maskGradId = `${prefix}-${corner}-fade`;

  // Smooth elliptical falloff prevents any visible bounding-box cutoff.
  const fade = svg("radialGradient", {
    id: maskGradId, gradientUnits: "userSpaceOnUse",
    cx: 0, cy: 0, r: 248, fx: 0, fy: 0,
    gradientTransform: "scale(1 0.62)",
  });
  fade.append(
    svg("stop", { offset: "0%", "stop-color": "#fff", "stop-opacity": 1 }),
    svg("stop", { offset: "34%", "stop-color": "#fff", "stop-opacity": .86 }),
    svg("stop", { offset: "68%", "stop-color": "#fff", "stop-opacity": .30 }),
    svg("stop", { offset: "100%", "stop-color": "#fff", "stop-opacity": 0 }),
  );
  const mask = svg("mask", { id: maskId, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: w, height: h });
  mask.append(svg("rect", { x: 0, y: 0, width: w, height: h, fill: `url(#${maskGradId})` }));

  const mist = svg("radialGradient", {
    id: mistId, gradientUnits: "userSpaceOnUse",
    cx: 0, cy: 0, r: 220, fx: 0, fy: 0,
    gradientTransform: "scale(1 0.58)",
  });
  mist.append(
    svg("stop", { class: "frost-mist-core", offset: "0%" }),
    svg("stop", { class: "frost-mist-mid", offset: "40%" }),
    svg("stop", { class: "frost-mist-edge", offset: "100%" }),
  );
  defs.append(fade, mask, mist);
  root.append(defs);

  const flipX = corner.endsWith("right");
  const flipY = corner.startsWith("bottom");
  const transform = `translate(${flipX ? w : 0} ${flipY ? h : 0}) scale(${flipX ? -1 : 1} ${flipY ? -1 : 1})`;
  const layer = svg("g", { transform });
  const content = svg("g", { mask: `url(#${maskId})` });
  content.append(svg("rect", { x: 0, y: 0, width: w, height: h, fill: `url(#${mistId})` }));

  // Delicate fern-like ice dendrites: spaced neatly along the top/bottom & side edges plus a crystalline corner cluster.
  let fineNeedles = "";
  let boldNeedles = "";
  const appendDendrite = (sx: number, sy: number, angle: number, length: number, bold: boolean) => {
    const ex = sx + Math.cos(angle) * length;
    const ey = sy + Math.sin(angle) * length;
    let d = `M${sx.toFixed(1)} ${sy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`;
    const pairs = Math.max(2, Math.min(5, Math.round(length / 13)));
    for (let b = 0; b < pairs; b++) {
      const t = .22 + (b / pairs) * .64;
      const bx = sx + (ex - sx) * t, by = sy + (ey - sy) * t;
      const span = length * (.22 - t * .13) * (.72 + rand() * .42);
      for (const side of [-1, 1]) {
        if (rand() < .16) continue;
        const ba = angle + side * (.52 + rand() * .20);
        const tx = bx + Math.cos(ba) * span, ty = by + Math.sin(ba) * span;
        d += `M${bx.toFixed(1)} ${by.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}`;
        if (bold && span > 8.5 && rand() < .35) {
          const mx = (bx + tx) * .55, my = (by + ty) * .55;
          const sub = ba + side * .45;
          d += `M${mx.toFixed(1)} ${my.toFixed(1)}L${(mx + Math.cos(sub) * span * .36).toFixed(1)} ${(my + Math.sin(sub) * span * .36).toFixed(1)}`;
        }
      }
    }
    if (bold) boldNeedles += d;
    else fineNeedles += d;
  };

  // Corner radiating crystalline web (clean, lacy, never a heavy stick cluster).
  const cornerRays = Math.round(8 * density);
  for (let i = 0; i < cornerRays; i++) {
    const sx = rand() * 5, sy = rand() * 5;
    const angle = (.08 + (i + .25 + rand() * .45) / cornerRays * .80) * (Math.PI / 2);
    const length = (34 + rand() * 48) * density;
    appendDendrite(sx, sy, angle, length, i % 3 === 0);
  }
  // Spaced slender frost icicles hanging inward along the horizontal edge (mirroring Antigravity's upper-right edge).
  const horizCount = Math.round(8 * density);
  for (let i = 0; i < horizCount; i++) {
    const along = 20 + (i / Math.max(1, horizCount - 1)) * 170 + (rand() - .5) * 14;
    const falloff = Math.max(.26, 1 - along / 225);
    const angle = (.42 + rand() * .24) * Math.PI;
    const length = (18 + rand() * 32) * falloff * density;
    appendDendrite(along, 0, angle, length, i < 2);
  }
  // Spaced slender frost icicles reaching inward along the vertical edge.
  const vertCount = Math.round(5 * density);
  for (let i = 0; i < vertCount; i++) {
    const along = 16 + (i / Math.max(1, vertCount - 1)) * 96 + (rand() - .5) * 10;
    const falloff = Math.max(.26, 1 - along / 130);
    const angle = (-.08 + rand() * .26) * Math.PI;
    const length = (16 + rand() * 26) * falloff * density;
    appendDendrite(0, along, angle, length, i === 0);
  }

  // Batched sparkling frosted-glass crystalline rime speckles (two lightweight paths, zero DOM bloat).
  let rimeSoft = "";
  let rimeCrisp = "";
  const speckleCount = Math.round(390 * density);
  for (let i = 0; i < speckleCount; i++) {
    let gx: number, gy: number;
    if (i < speckleCount * .60) {
      const radial = rand() ** 1.38;
      const theta = rand() * (Math.PI / 2);
      gx = Math.cos(theta) * radial * w * .90;
      gy = Math.sin(theta) * radial * h * .90;
    } else {
      const along = rand() ** 1.15;
      const depth = rand() ** 2.4;
      if (i % 3 !== 0) {
        gx = along * w * .88;
        gy = depth * 28;
      } else {
        gx = depth * 30;
        gy = along * h * .82;
      }
    }
    const r = .50 + rand() ** 2 * 1.15;
    // Tiny faceted diamond ice grain centered at (gx, gy).
    const grain = `M${gx.toFixed(1)} ${(gy - r).toFixed(1)}l${r.toFixed(2)} ${r.toFixed(2)}-${r.toFixed(2)} ${r.toFixed(2)}-${r.toFixed(2)} -${r.toFixed(2)}Z`;
    if (rand() < .34) rimeCrisp += grain;
    else rimeSoft += grain;
  }

  content.append(
    svg("path", { class: "frost-rime-soft", d: rimeSoft }),
    svg("path", { class: "frost-rime-crisp", d: rimeCrisp }),
    svg("path", { class: "frost-needles-fine", d: fineNeedles }),
    svg("path", { class: "frost-needles-bold", d: boldNeedles }),
  );
  layer.append(content);
  root.append(layer);
  return root;
}

let snowfieldNumber = 0;

/** Edges that carry a perimeter plate of the snowfall. The SVG corner frost along them yields to the plate. */
type PlatedEdges = readonly ("top" | "bottom")[];

/** Mount the snow layer without a framework. Its host sets the containing block. */
export function mountSnowfall(host: HTMLElement, sink?: SnowPointerSink, platedEdges: PlatedEdges = []) {
  const doc = host.ownerDocument;
  const field = doc.createElement("div");
  field.className = "platform-snowfield";
  field.setAttribute("aria-hidden", "true");
  const svg: SvgFactory = (name, attributes) => {
    const element = doc.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    return element;
  };
  const id = `fuyao-snowbank-${++snowfieldNumber}`;
  const viewWidth = doc.defaultView?.innerWidth || host.clientWidth;
  const viewHeight = doc.defaultView?.innerHeight || host.clientHeight;
  const initialScale = snowfieldScale(viewWidth, viewHeight);
  field.style.setProperty("--snow-scale", String(initialScale));

  const flakesLayer = doc.createElement("div");
  flakesLayer.className = "platform-snow-flakes";
  const crystals = makeSnowfield(viewWidth);
  for (const { kind, arm, diameter, ink, weight, sheen } of crystals) {
    const size = +(diameter * initialScale).toFixed(2);
    const crystal = svg("svg", { class: "platform-snow-crystal", viewBox: "-12 -12 24 24", width: size, height: size });
    if (kind === "dust") {
      crystal.dataset.snowDust = "";
      if (diameter >= 6.8) crystal.dataset.near = "true";
      crystal.append(
        svg("circle", { class: "snow-dust-halo", cx: 0, cy: 0, r: 10.6, opacity: +(ink * .42).toFixed(2) }),
        svg("circle", { class: "snow-dust-body", cx: 0, cy: 0, r: 7.6, opacity: +(ink * .92).toFixed(2) }),
        svg("circle", { class: "snow-dust-core", cx: 0, cy: 0, r: 3.4, opacity: +Math.min(1, ink * 1.05).toFixed(2) }),
      );
      if (sheen) {
        const gleam = svg("g", { class: "snow-gleam", transform: `rotate(${sheen.angle})` });
        gleam.style.animationDuration = `${sheen.duration}s`;
        gleam.style.animationDelay = `${sheen.delay}s`;
        gleam.append(svg("path", { class: "snow-glint", d: "M0 -6.4Q.35 -1.1 6.4 0Q.35 1.1 0 6.4Q-.35 1.1 -6.4 0Q-.35 -1.1 0 -6.4Z" }));
        crystal.append(gleam);
      }
    } else {
      if (diameter >= 17) crystal.dataset.near = "true";
      for (let angle = 0; angle < 360; angle += 60) {
        crystal.append(svg("path", { class: "crystal-arm", d: arm, "stroke-width": weight, opacity: ink, transform: `rotate(${angle})` }));
      }
      crystal.append(svg("circle", { class: "snow-crystal-core", cx: 0, cy: 0, r: 2.0, opacity: +(ink * .78).toFixed(2) }));
      if (sheen) {
        const gleam = svg("g", { class: "snow-gleam", transform: `rotate(${sheen.angle})` });
        gleam.style.animationDuration = `${sheen.duration}s`;
        gleam.style.animationDelay = `${sheen.delay}s`;
        gleam.append(
          svg("path", { class: "snow-facet", d: arm, pathLength: 1 }),
          svg("path", { class: "snow-glint", d: "M0 -10.8Q.16 -8.9 1.45 -8.65Q.16 -8.42 0 -6.75Q-.16 -8.42 -1.45 -8.65Q-.16 -8.9 0 -10.8Z" }),
        );
        crystal.append(gleam);
      }
    }
    flakesLayer.append(crystal);
  }
  const bank = svg("svg", { class: "platform-snowbank", viewBox: `0 0 360 ${snowbankHeight}`, preserveAspectRatio: "none" });
  const defs = svg("defs", {});
  const ridge = svg("path", { class: "platform-snowbank-ridge", id });
  const ice = svg("linearGradient", {
    id: `${id}-ice`,
    gradientUnits: "userSpaceOnUse",
    x1: 0,
    x2: 0,
    y1: snowbankHeight - 13,
    y2: snowbankHeight,
  });
  ice.append(
    svg("stop", { class: "snowbank-crest", offset: "0%" }),
    svg("stop", { class: "snowbank-powder", offset: "38%" }),
    svg("stop", { class: "snowbank-shade", offset: "86%" }),
    svg("stop", { class: "snowbank-base", offset: "100%" }),
  );
  defs.append(ridge, ice);
  const crest = svg("path", {
    class: "platform-snowbank-crest",
    fill: "none",
    "vector-effect": "non-scaling-stroke",
  });
  bank.append(
    defs,
    svg("use", { class: "snowbank-surface", href: `#${id}`, fill: `url(#${id}-ice)` }),
    crest,
  );
  const corners = [
    ["top-right", 19731, 1.06], ["bottom-left", 42859, .95], ["bottom-right", 71347, .82], ["top-left", 93113, .72],
  ] as const;
  // Each frost has its own seed, so the frost of the edges without a plate stays as it was.
  const frosts = corners
    .filter(([corner]) => !platedEdges.some(edge => corner.startsWith(edge)))
    .map(([corner, seed, density]) => buildCornerFrost(svg, id, corner, seed, density));
  field.append(...frosts, bank, flakesLayer);
  host.append(field);
  const motion = startSnowfall(field, ridge, crystals, sink);
  return {
    setPaused(value: boolean) { motion?.setPaused(value); },
    destroy() { motion?.stop(); field.remove(); },
  };
}
