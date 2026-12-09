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
  speed: number;
  ink: number;
  weight: number;
  bounce: number;
};

function random(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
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
    const diameter = 3.2 + 5.0 * Math.random() ** 1.3;
    const depth = Math.min(1, (diameter - 3.2) / 5.0);
    const duration = diameter >= 5.8 ? random(4.8, 8.6) : 0;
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
      speed: 19 + depth * 17 + random(0, 8),
      ink: .56 + .40 * Math.sqrt(depth),
      weight: 0,
      bounce: 16 + (1 - depth * .35) * 16 + random(0, 6),
    };
  }
  const diameter = 9.5 + 13.5 * Math.random() ** 1.45;
  const needle = chosen === "needle";
  const plate = chosen === "plate";
  // Two to four fine tiers stay crisp at dainty crystal sizes; larger dendrites keep secondary forks.
  const tiers = needle ? 2 : plate ? 2 : diameter < 14 ? 3 : 4;
  const tip = needle ? 10.6 : 10;
  let arm = `M0 0L-.19 -3.4L0 -${tip}L.19 -3.4Z`;
  for (let i = 0; i < tiers; i++) {
    const y = -(2.6 + i * (5.9 / tiers));
    const span = (needle ? random(1.25, 2.2) : random(1.9, 2.85)) * (1 - i / tiers * .32);
    const lift = span * (needle ? 1.05 : .82);
    for (const side of [-1, 1]) {
      arm += `M0 ${y.toFixed(2)}l${(side * span).toFixed(2)} -${lift.toFixed(2)}`;
      if (chosen === "dendrite" && diameter >= 14 && i < 2) {
        arm += `M${(side * span * .62).toFixed(2)} ${(y - lift * .62).toFixed(2)}l${(side * .18).toFixed(2)} -1.18`;
      }
    }
  }
  if (plate) arm += "M0 -4.8L1.32 -7.5L0 -10L-1.32 -7.5ZM0 0L.9 -1.56H-.9Z";
  const depth = Math.min(1, (diameter - 9.5) / 13.5);
  const duration = diameter >= 13.5 ? random(5.4, 9.6) : 0;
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
    speed: 22 + depth * 17 + random(0, 9),
    ink: .58 + .38 * Math.sqrt(depth),
    weight: needle ? .78 : plate ? .62 : .70,
    bounce: 13 + (1 - depth * .38) * 14 + random(0, 5),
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

function snowbankCurves(levels: readonly number[]) {
  const end = levels.length - 1;
  const step = 360 / end;
  const startY = (snowbankHeight - levels[0]).toFixed(2);
  let curves = "";
  for (let i = 0; i < end; i++) {
    const y = snowbankHeight - levels[i], nextY = snowbankHeight - levels[i + 1];
    curves += ` Q${(i * step).toFixed(2)} ${y.toFixed(2)} ${((i + .5) * step).toFixed(2)} ${((y + nextY) / 2).toFixed(2)}`;
  }
  const finalY = (snowbankHeight - levels[end]).toFixed(2);
  curves += ` Q360 ${finalY} 360 ${finalY}`;
  return { startY, curves };
}

function snowbankPaths(levels: readonly number[]) {
  const { startY, curves } = snowbankCurves(levels);
  return {
    fill: `M0 ${snowbankHeight} V${startY}${curves} V${snowbankHeight} Z`,
    crest: `M0 ${startY}${curves}`,
  };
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
  const bankSegments = Math.max(36, Math.min(160, Math.round(layer.clientWidth / 11) + 1));
  const phaseA = random(0, Math.PI * 2);
  const phaseB = random(0, Math.PI * 2);
  const phaseC = random(0, Math.PI * 2);
  const capacities = Array.from({ length: bankSegments }, (_, i) => {
    const location = i / (bankSegments - 1);
    const edge = Math.max(0, 1 - Math.min(location, 1 - location) / .09);
    const macro = 1.45 * Math.sin(location * 11 * Math.PI + phaseA);
    const meso = 1.05 * Math.sin(location * 25 * Math.PI + phaseB);
    const micro = .62 * Math.cos(location * 47 * Math.PI + phaseC);
    return Math.max(6.2, 9.6 + macro + meso + micro + random(-.5, .5) + 3.4 * edge ** 1.8);
  });
  // Start with a delicate natural winter coat (~64% of target drift) so the snowbank is legible on load,
  // while falling and bouncing snowflakes organically build the ridge up to full maturity.
  const levels = capacities.map(cap => cap * .64);
  const paintBank = () => {
    const { fill, crest: crestPath } = snowbankPaths(levels);
    ridge.setAttribute("d", fill);
    if (crest) crest.setAttribute("d", crestPath);
  };
  paintBank();
  layer.toggleAttribute("data-snow-accumulated", true);
  let paused = false;
  const bankIndex = (x: number) =>
    Math.max(0, Math.min(bankSegments - 1, Math.round(x / Math.max(1, layer.clientWidth) * (bankSegments - 1))));
  const deposit = (index: number, diameter: number, scale = 1) => {
    const depth = (.65 + diameter / 24) * scale;
    const weights = [1, .76, .42, .16];
    for (let i = Math.max(0, index - 3); i <= Math.min(levels.length - 1, index + 3); i++) {
      const weight = weights[Math.abs(i - index)];
      levels[i] += depth * weight * (1 - levels[i] / capacities[i]);
    }
    paintBank();
  };
  const syncBank = () => {
    layer.toggleAttribute("data-snow-paused", Boolean(paused || doc.hidden));
    for (const node of crest ? [ridge, crest] : [ridge]) {
      for (const transition of node.getAnimations?.() ?? []) {
        if (paused || doc.hidden) transition.pause(); else transition.play();
      }
    }
  };
  syncBank();
  if (typeof view.Element.prototype.animate !== "function") {
    layer.dataset.snowFallback = "";
    const onLanded = (event: AnimationEvent) => {
      if (paused || doc.hidden) return;
      const index = particles.indexOf(event.target as SVGSVGElement);
      if (index >= 0) {
        const lane = parseFloat(particles[index].style.left) / 100 * layer.clientWidth;
        const landing = bankIndex(lane + 14 + crystals[index].diameter / 2);
        deposit(landing, crystals[index].diameter);
        particles[index].style.setProperty("--snow-depth", `${levels[landing]}px`);
      }
    };
    const sync = () => {
      syncBank();
      for (const flake of particles) flake.style.animationPlayState = paused || doc.hidden ? "paused" : "running";
    };
    particles.forEach((flake, index) => {
      flake.style.left = `${random(0, 98)}%`;
      const duration = Math.max(1, layer.clientHeight / crystals[index].speed);
      flake.style.animationDuration = `${duration}s`;
      flake.style.animationDelay = `${-random(0, duration)}s`;
    });
    sync();
    layer.addEventListener("animationiteration", onLanded);
    doc.addEventListener("visibilitychange", sync);
    return { stop() {
      delete layer.dataset.snowFallback;
      layer.removeEventListener("animationiteration", onLanded);
      doc.removeEventListener("visibilitychange", sync);
    }, setPaused(value: boolean) { paused = value; sync(); } };
  }
  const animations = new Map<SVGSVGElement, Animation>();
  const settling = new Set<SVGSVGElement>();
  const breeze = (Math.random() < .5 ? -1 : 1) * random(10, 22);
  let drag: { index: number; pointerId: number; offsetX: number; offsetY: number; angle: number; x: number; y: number } | undefined;

  function animate(flake: SVGSVGElement, frames: Keyframe[], duration: number, finished: () => void) {
    const previous = animations.get(flake);
    if (previous) { previous.onfinish = null; previous.cancel(); }
    const animation = flake.animate(frames, { duration, fill: "forwards" });
    animations.set(flake, animation);
    if (paused || doc.hidden) animation.pause();
    animation.onfinish = finished;
  }

  const fall = (index: number, x: number, y: number, angle = random(-28, 28), fadeIn = false) => {
    const flake = particles[index];
    const { kind, diameter, speed, bounce } = crystals[index];
    const isDust = kind === "dust";
    const width = Math.max(1, layer.clientWidth);
    const height = Math.max(1, layer.clientHeight);
    const tipFactor = isDust ? .78 : .88;
    const rawDrift = breeze * (Math.max(80, height - y) / 420) + random(-22, 22);
    const endX = Math.max(-diameter * .35, Math.min(width - diameter * .65, x + rawDrift));
    const drift = endX - x;
    const landing = bankIndex(endX + diameter / 2);
    // Place the crystal tips or snow dust edge right onto the snowbank crest.
    const floor = height - levels[landing] - tipFactor * diameter;
    const travel = Math.max(0, floor - y);
    const tilt = isDust ? random(-22, 22) : random(-44, 44);
    const duration = Math.max(60, 1000 * travel / speed);
    const period = random(3.8, 6.8);
    const cycles = Math.min(6.5, duration / (period * 1000));
    const swing = Math.min(isDust ? 9 + diameter * 1.4 : diameter * .65, Math.max(4, travel * .08));
    const phase = random(0, Math.PI * 2);
    const startWave = Math.sin(phase);
    const finalWave = Math.sin(phase + cycles * 2 * Math.PI);
    // Occasional antigravity mid-air updraft gently lifts a flake upward before it resumes drifting down.
    const hasUpdraft = travel > 150 && Math.random() < .38;
    const updraftCenter = random(.30, .70);
    const updraftSpan = random(.09, .12);
    const updraftLift = hasUpdraft ? Math.min(34, travel * .065) * (isDust ? 1.1 : .9) : 0;
    const samples = Math.max(4, Math.ceil(cycles * 12) + (hasUpdraft ? 10 : 2));
    const keys: Keyframe[] = Array.from({ length: samples }, (_, i) => {
      const p = i / (samples - 1);
      const wave = Math.sin(phase + p * cycles * 2 * Math.PI);
      // Subtract the line between the endpoints so dragging and snowbank contact stay continuous.
      const flutter = wave - (startWave + (finalWave - startWave) * p);
      const nextX = x + drift * p + swing * flutter;
      let liftY = 0;
      if (updraftLift > 0) {
        const u = (p - (updraftCenter - updraftSpan)) / (updraftSpan * 2);
        if (u > 0 && u < 1) liftY = updraftLift * Math.sin(Math.PI * u) ** 2;
      }
      const bob = Math.sin(p * Math.PI) * Math.sin(phase * .7 + p * cycles * Math.PI * 2.4) * Math.min(4, travel * .015);
      const nextY = y + travel * p - liftY + bob;
      const nextAngle = angle + tilt * p + flutter * Math.min(14, travel * .05);
      const frame: Keyframe = {
        transform: `translate3d(${nextX.toFixed(2)}px,${nextY.toFixed(2)}px,0) rotate(${nextAngle.toFixed(1)}deg)`,
      };
      if (fadeIn) frame.opacity = Math.min(1, p / .10);
      return frame;
    });
    animate(flake, keys, duration, () => {
      const endY = y + travel, rotation = angle + tilt;
      const currentHeight = Math.max(1, layer.clientHeight);
      const currentWidth = Math.max(1, layer.clientWidth);
      const contact = bankIndex(endX + diameter / 2);
      // A resized viewport may put the surface below the original landing point.
      if (endY + 1 < currentHeight - levels[contact] - tipFactor * diameter) {
        fall(index, endX, endY, rotation);
        return;
      }
      settling.add(flake);
      deposit(contact, diameter, .65);
      // Signature antigravity touch-and-bounce: pop softly upward, arc down, micro-skip, then melt into the bank.
      const hopHeight1 = Math.min(currentHeight * .16, bounce * random(.88, 1.22));
      const hopDx1 = (breeze >= 0 ? 1 : -1) * random(9, 24) + random(-7, 7);
      const hopEndX1 = Math.max(0, Math.min(currentWidth - diameter, endX + hopDx1));
      const hopContact1 = bankIndex(hopEndX1 + diameter / 2);
      const hopEndY1 = currentHeight - levels[hopContact1] - tipFactor * diameter;
      const hopSpin1 = (hopEndX1 >= endX ? 1 : -1) * random(14, 34);
      const hopHeight2 = hopHeight1 * random(.32, .42);
      const hopEndX2 = Math.max(0, Math.min(currentWidth - diameter, hopEndX1 + (hopEndX1 - endX) * .45));
      const hopContact2 = bankIndex(hopEndX2 + diameter / 2);
      const hopEndY2 = currentHeight - levels[hopContact2] - tipFactor * diameter;
      const hopSpin2 = hopSpin1 * .42;

      const bounceFrames: Keyframe[] = [{ transform: keys[keys.length - 1].transform, opacity: 1 }];
      const hop1Steps = 8;
      for (let step = 1; step <= hop1Steps; step++) {
        const u = step / hop1Steps;
        const arc = Math.sin(Math.PI * u) ** .88;
        const bx = endX + (hopEndX1 - endX) * u;
        const by = endY + (hopEndY1 - endY) * u - hopHeight1 * arc;
        const br = rotation + hopSpin1 * u;
        const bs = 1 + .05 * arc;
        bounceFrames.push({
          offset: +(u * .56).toFixed(3),
          transform: `translate3d(${bx.toFixed(2)}px,${by.toFixed(2)}px,0) rotate(${br.toFixed(1)}deg) scale(${bs.toFixed(3)})`,
          opacity: 1,
        });
      }
      const hop2Steps = 5;
      for (let step = 1; step <= hop2Steps; step++) {
        const u = step / hop2Steps;
        const arc = Math.sin(Math.PI * u) ** .90;
        const bx = hopEndX1 + (hopEndX2 - hopEndX1) * u;
        const by = hopEndY1 + (hopEndY2 - hopEndY1) * u - hopHeight2 * arc;
        const br = rotation + hopSpin1 + hopSpin2 * u;
        bounceFrames.push({
          offset: +(.56 + u * .22).toFixed(3),
          transform: `translate3d(${bx.toFixed(2)}px,${by.toFixed(2)}px,0) rotate(${br.toFixed(1)}deg)`,
          opacity: 1,
        });
      }
      const finalRot = rotation + hopSpin1 + hopSpin2;
      const settleFrame = (fraction: number, scale: number) =>
        `translate3d(${(hopEndX2 + (hopEndX2 - hopEndX1) * .12 * fraction).toFixed(2)}px,${(hopEndY2 + diameter * .34 * fraction).toFixed(2)}px,0) rotate(${(finalRot + hopSpin2 * .2 * fraction).toFixed(1)}deg) scale(${scale})`;
      bounceFrames.push(
        { offset: .89, transform: settleFrame(.65, .88), opacity: .64, easing: "ease-out" },
        { transform: settleFrame(1, .68), opacity: 0 },
      );
      const bounceDuration = Math.round(1150 + hopHeight1 * 18 + diameter * 8);
      animate(flake, bounceFrames, bounceDuration, () => {
        deposit(hopContact2, diameter, .45);
        settling.delete(flake);
        fall(index, random(0, Math.max(1, layer.clientWidth - diameter)), -diameter, random(-28, 28), true);
      });
    });
  };
  particles.forEach((_, index) => fall(
    index,
    random(0, Math.max(0, layer.clientWidth - crystals[index].diameter)),
    random(-crystals[index].diameter, layer.clientHeight * .94),
  ));

  const release = () => {
    if (!drag) return;
    const { index, x, y, angle } = drag;
    drag = undefined;
    particles[index].style.removeProperty("transform");
    fall(index, x, y, angle);
  };
  const press = ({ clientX, clientY, pointerId }: SnowPointer) => {
    if (paused || doc.hidden || drag) return;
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
  const w = 240, h = 150;
  const root = svg("svg", {
    class: `platform-frost platform-frost-${corner}`,
    viewBox: `0 0 ${w} ${h}`,
    "aria-hidden": "true",
  });
  const defs = svg("defs", {});
  const maskId = `${prefix}-${corner}-mask`;
  const mistId = `${prefix}-${corner}-mist`;
  const maskGradId = `${prefix}-${corner}-fade`;

  // Wide elliptical fade ensures frosted glass mist & needles dissolve organically with zero hard edges.
  const fade = svg("radialGradient", {
    id: maskGradId, gradientUnits: "userSpaceOnUse",
    cx: 0, cy: 0, r: 225, fx: 0, fy: 0,
    gradientTransform: "scale(1 0.66)",
  });
  fade.append(
    svg("stop", { offset: "0%", "stop-color": "#fff", "stop-opacity": 1 }),
    svg("stop", { offset: "38%", "stop-color": "#fff", "stop-opacity": .82 }),
    svg("stop", { offset: "72%", "stop-color": "#fff", "stop-opacity": .26 }),
    svg("stop", { offset: "100%", "stop-color": "#fff", "stop-opacity": 0 }),
  );
  const mask = svg("mask", { id: maskId, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: w, height: h });
  mask.append(svg("rect", { x: 0, y: 0, width: w, height: h, fill: `url(#${maskGradId})` }));

  const mist = svg("radialGradient", {
    id: mistId, gradientUnits: "userSpaceOnUse",
    cx: 0, cy: 0, r: 215, fx: 0, fy: 0,
    gradientTransform: "scale(1 0.64)",
  });
  mist.append(
    svg("stop", { class: "frost-mist-core", offset: "0%" }),
    svg("stop", { class: "frost-mist-mid", offset: "45%" }),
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

  // Slender window-frost ice needles reaching gently along the edges and radiating softly from the corner.
  let fineNeedles = "";
  let boldNeedles = "";
  const cornerRays = Math.round(9 * density);
  for (let i = 0; i < cornerRays; i++) {
    const sx = rand() * 8, sy = rand() * 8;
    const angle = (.06 + (i + rand() * .6) / cornerRays * .84) * (Math.PI / 2);
    const length = (38 + rand() * 58) * density;
    const ex = sx + Math.cos(angle) * length;
    const ey = sy + Math.sin(angle) * length;
    let d = `M${sx.toFixed(1)} ${sy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`;
    const pairs = 2 + Math.floor(rand() * 3);
    for (let b = 0; b < pairs; b++) {
      const t = .24 + (b / pairs) * .62;
      const bx = sx + (ex - sx) * t, by = sy + (ey - sy) * t;
      const span = length * (.20 - t * .12) * (.65 + rand() * .5);
      for (const side of [-1, 1]) {
        if (rand() < .25) continue;
        const ba = angle + side * (.44 + rand() * .26);
        d += `M${bx.toFixed(1)} ${by.toFixed(1)}L${(bx + Math.cos(ba) * span).toFixed(1)} ${(by + Math.sin(ba) * span).toFixed(1)}`;
      }
    }
    if (i % 3 === 0) boldNeedles += d;
    else fineNeedles += d;
  }
  // Delicate crystalline frost icicles trailing inward along the horizontal & vertical edges.
  const edgeSpurs = Math.round(14 * density);
  for (let i = 0; i < edgeSpurs; i++) {
    const horizontal = i < Math.round(edgeSpurs * .65);
    const along = horizontal ? 16 + rand() * 170 : 14 + rand() * 98;
    const falloff = Math.max(.22, 1 - along / (horizontal ? 205 : 122));
    const sx = horizontal ? along : 0;
    const sy = horizontal ? 0 : along;
    const angle = horizontal ? (.34 + rand() * .34) * Math.PI : (-.06 + rand() * .34) * Math.PI;
    const length = (16 + rand() * 38) * falloff * density;
    const ex = sx + Math.cos(angle) * length;
    const ey = sy + Math.sin(angle) * length;
    let d = `M${sx.toFixed(1)} ${sy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`;
    const t = .42 + rand() * .24;
    const bx = sx + (ex - sx) * t, by = sy + (ey - sy) * t;
    const span = length * (.24 + rand() * .16);
    for (const side of [-1, 1]) {
      const ba = angle + side * (.42 + rand() * .22);
      d += `M${bx.toFixed(1)} ${by.toFixed(1)}L${(bx + Math.cos(ba) * span).toFixed(1)} ${(by + Math.sin(ba) * span).toFixed(1)}`;
    }
    fineNeedles += d;
  }
  content.append(
    svg("path", { class: "frost-needles-fine", d: fineNeedles }),
    svg("path", { class: "frost-needles-bold", d: boldNeedles }),
  );

  // Lush powdery crystalline rime stipple concentrated near the corner and along edges, matching frosted glass.
  const grains = svg("g", { class: "frost-rime" });
  const speckleCount = Math.round(210 * density);
  for (let i = 0; i < speckleCount; i++) {
    let gx: number, gy: number, dist: number;
    if (i < speckleCount * .68) {
      const radial = rand() ** 1.45;
      const theta = rand() * (Math.PI / 2);
      gx = Math.cos(theta) * radial * w * .92;
      gy = Math.sin(theta) * radial * h * .92;
      dist = radial;
    } else {
      // Extra powdery rime dusting hugging the edge rim.
      const along = rand() ** 1.3;
      const depth = rand() ** 2.1;
      if (i % 3 !== 0) {
        gx = along * w * .88;
        gy = depth * 36;
      } else {
        gx = depth * 38;
        gy = along * h * .84;
      }
      dist = Math.min(1, Math.hypot(gx / w, gy / h));
    }
    const r = .42 + rand() ** 1.8 * 1.15;
    const op = (.16 + (1 - dist) * .54) * (.50 + rand() * .50);
    grains.append(svg("circle", { cx: gx.toFixed(1), cy: gy.toFixed(1), r: r.toFixed(2), opacity: op.toFixed(2) }));
  }
  content.append(grains);
  layer.append(content);
  root.append(layer);
  return root;
}

let snowfieldNumber = 0;

/** Mount the snow layer without a framework. Its host sets the containing block. */
export function mountSnowfall(host: HTMLElement, sink?: SnowPointerSink) {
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
  const crystals = makeSnowfield(doc.defaultView?.innerWidth ?? host.clientWidth);
  for (const { kind, arm, diameter, ink, weight, sheen } of crystals) {
    const crystal = svg("svg", { class: "platform-snow-crystal", viewBox: "-12 -12 24 24", width: diameter, height: diameter });
    if (kind === "dust") {
      crystal.dataset.snowDust = "";
      if (diameter >= 5.8) crystal.dataset.near = "true";
      crystal.append(
        svg("circle", { class: "snow-dust-halo", cx: 0, cy: 0, r: 10.6, opacity: +(ink * .34).toFixed(2) }),
        svg("circle", { class: "snow-dust-body", cx: 0, cy: 0, r: 7.2, opacity: +(ink * .84).toFixed(2) }),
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
      if (diameter >= 15) crystal.dataset.near = "true";
      for (let angle = 0; angle < 360; angle += 60) {
        crystal.append(svg("path", { class: "crystal-arm", d: arm, "stroke-width": weight, opacity: ink, transform: `rotate(${angle})` }));
      }
      crystal.append(svg("circle", { class: "snow-crystal-core", cx: 0, cy: 0, r: 1.9, opacity: +(ink * .75).toFixed(2) }));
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
    field.append(crystal);
  }
  const bank = svg("svg", { class: "platform-snowbank", viewBox: `0 0 360 ${snowbankHeight}`, preserveAspectRatio: "none" });
  const defs = svg("defs", {});
  const ridge = svg("path", { class: "platform-snowbank-ridge", id });
  const ice = svg("linearGradient", {
    id: `${id}-ice`,
    gradientUnits: "userSpaceOnUse",
    x1: 0,
    x2: 0,
    y1: snowbankHeight - 12,
    y2: snowbankHeight,
  });
  ice.append(
    svg("stop", { class: "snowbank-crest", offset: "0%" }),
    svg("stop", { class: "snowbank-powder", offset: "48%" }),
    svg("stop", { class: "snowbank-shade", offset: "88%" }),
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
  const frosts = [
    buildCornerFrost(svg, id, "top-right", 19731, 1.05),
    buildCornerFrost(svg, id, "bottom-left", 42859, .92),
    buildCornerFrost(svg, id, "bottom-right", 71347, .85),
    buildCornerFrost(svg, id, "top-left", 93113, .62),
  ];
  field.prepend(...frosts, bank);
  host.append(field);
  const motion = startSnowfall(field, ridge, crystals, sink);
  return {
    setPaused(value: boolean) { motion?.setPaused(value); },
    destroy() { motion?.stop(); field.remove(); },
  };
}
