export type SeasonalEffect = "spring-blossoms" | "summer-pond" | "autumn-leaves";

export function isSeasonalEffect(id: string): id is SeasonalEffect {
  return id === "spring-blossoms" || id === "summer-pond" || id === "autumn-leaves";
}

// Ordered from submerged ripples to the animals standing or flying over the bank.
const svgBankFrames = [
  ["still", 0], ["base", 1], ["ripples", 4], ["leaves", 2], ["flowers", 3],
  ["splash", 8], ["splash-return", 8], ["frog", 5], ["frog-air", 9],
] as const;

const pngBankLayers = [
  ["still", "still"], ["base", "base"], ["ripples", "ripples"], ["koi", "koi"],
  ["leaves", "leaves"], ["flowers", "flowers"], ["splash", "splash"],
  ["splash-return", "splash"], ["frog", "frog"], ["frog-air", "frog-air"],
] as const;

type FallArt = {
  size: readonly [number, number];
  turn: number;
  kind?: "floret" | "glide";
  swayScale?: number;
};

// 8-sprite gongbi PNG seasonal atlases (1024x128 horizontal strips, 128x128 per tile).
// Order arrays interleave all 8 variants on even indices too so narrow screens keep full variety.
const springPngSpec = {
  arts: 8,
  count: 36,
  order: [0, 1, 2, 5, 3, 0, 4, 1, 5, 2, 6, 0, 7, 4, 1, 3] as const,
  art: [
    { size: [10, 10], turn: 4.0 },                                  // 0: blush sakura petal
    { size: [10, 10], turn: 4.2 },                                  // 1: coral peach petal
    { size: [16, 13], turn: 4.6, kind: "floret", swayScale: 0.72 }, // 2: 5-petal pink sakura
    { size: [15, 12], turn: 4.6, kind: "floret", swayScale: 0.72 }, // 3: 5-petal ivory pear blossom
    { size: [15, 13], turn: 5.8 },                                  // 4: emerald willow leaf
    { size: [10, 9], turn: 3.8 },                                   // 5: curled 3/4 sakura petal
    { size: [14, 10], turn: 5.0, kind: "floret", swayScale: 0.78 }, // 6: rosy peach flower bud
    { size: [20, 12], turn: 3.6, kind: "glide", swayScale: 1.25 },  // 7: cream-blush spring butterfly
  ] satisfies readonly FallArt[],
};

const autumnPngSpec = {
  arts: 8,
  count: 32,
  order: [0, 5, 1, 4, 2, 0, 3, 5, 4, 2, 5, 1, 6, 3, 7, 4] as const,
  art: [
    { size: [20, 18], turn: 7.0 },                                  // 0: crimson red maple leaf
    { size: [19, 17], turn: 6.8 },                                  // 1: burnt-orange maple leaf
    { size: [17, 15], turn: 5.6 },                                  // 2: golden fan ginkgo leaf
    { size: [21, 18], turn: 7.4 },                                  // 3: caramel wutong leaf
    { size: [12, 10], turn: 4.2, kind: "floret", swayScale: 0.80 }, // 4: 3-floret osmanthus cluster
    { size: [10, 8], turn: 3.8, kind: "floret", swayScale: 0.85 },  // 5: single golden osmanthus
    { size: [16, 14], turn: 6.2 },                                  // 6: bronze serrated oak/birch leaf
    { size: [15, 12], turn: 5.2, kind: "glide", swayScale: 1.35 },  // 7: feathery autumn reed fluff
  ] satisfies readonly FallArt[],
};

function isPngSource(src: string) {
  return /^data:image\/png[;,]/i.test(src) || /\.png(?:$|[?#])/i.test(src);
}

function picture(doc: Document, src: string, className: string) {
  const img = doc.createElement("img");
  img.className = className;
  img.alt = "";
  img.draggable = false;
  img.src = src;
  return img;
}

function frame(src: string, index: number, width: number, height: number) {
  return index === 0 ? src : `${src}#svgView(viewBox(${index * width},0,${width},${height}))`;
}

function random(low: number, high: number) {
  return low + Math.random() * (high - low);
}

// src comes from the bundled illustration registry, or the robot's verified archive.
export function createSeasonalScene(
  doc: Document,
  effect: SeasonalEffect,
  src: string,
  sceneLayers?: Readonly<Record<string, string>>,
) {
  const stage = doc.createElement("div");
  stage.setAttribute("aria-hidden", "true");
  if (effect === "summer-pond") {
    stage.className = "season-pond";
    const usePngLayers = sceneLayers !== undefined && Object.keys(sceneLayers).length > 0;
    const layer = (name: string, sourceUrl: string) => {
      const img = picture(doc, sourceUrl, `pond-${name}`);
      img.hidden = name !== "still";
      return img;
    };
    for (const side of ["left", "right"]) {
      const bank = doc.createElement("div");
      bank.className = `pond-bank pond-${side}`;
      if (usePngLayers) {
        for (const [name, key] of pngBankLayers) {
          const url = key === "still" ? src : sceneLayers[key];
          if (url) bank.append(layer(name, url));
        }
        const flight = doc.createElement("span");
        flight.className = "pond-flight";
        if (sceneLayers.wings) flight.append(layer("wings", sceneLayers.wings));
        if (sceneLayers.dragonfly) flight.append(layer("dragonfly", sceneLayers.dragonfly));
        bank.append(flight);
      } else {
        for (const [name, index] of svgBankFrames) bank.append(layer(name, frame(src, index, 1200, 150)));
        const flight = doc.createElement("span");
        flight.className = "pond-flight";
        flight.append(layer("wings", frame(src, 7, 1200, 150)), layer("dragonfly", frame(src, 6, 1200, 150)));
        bank.append(flight);
      }
      stage.append(bank);
    }
    return stage;
  }

  stage.className = `season-fall ${effect}`;
  const spring = effect === "spring-blossoms";
  const pngAtlas = isPngSource(src);
  const spec = pngAtlas ? (spring ? springPngSpec : autumnPngSpec) : undefined;
  const variants = spec ? spec.order : (spring ? [0, 1, 2, 0, 1, 1, 3, 0] : [0, 2, 3, 1, 2, 0, 1, 2]);
  if (pngAtlas && spec) {
    stage.setAttribute("data-season-atlas", "png");
    stage.style.setProperty("--season-atlas", `url("${src}")`);
    stage.style.setProperty("--season-arts", String(spec.arts));
  } else {
    for (let i = 0; i < 4; i++) {
      stage.style.setProperty(`--season-art-${i}`, `url("${frame(src, i, 64, 64)}")`);
    }
  }
  const count = spec ? spec.count : (spring ? 32 : 28);
  for (let i = 0; i < count; i++) {
    const particle = doc.createElement("span");
    const sway = doc.createElement("span");
    const face = doc.createElement("span");
    const variant = variants[i % variants.length];
    const near = Math.random();
    let diameter: number;
    let turnBase: number;
    let swayScale = 1;
    let extraClass: string | undefined;
    if (spec) {
      const art = spec.art[variant];
      diameter = art.size[0] + near * art.size[1];
      turnBase = art.turn;
      swayScale = art.swayScale ?? 1;
      if (art.kind === "floret") extraClass = "season-floret";
      else if (art.kind === "glide") extraClass = "season-glide";
    } else {
      const wholeFlower = spring && variant >= 2;
      const maple = !spring && variant <= 1;
      diameter = maple ? 18 + near * 20 : wholeFlower ? 14 + near * 13 : 9 + near * 11;
      turnBase = maple ? 7 : 4;
      swayScale = wholeFlower ? 0.72 : 1;
      if (wholeFlower || (!spring && !maple)) extraClass = "season-floret";
    }
    const fall = (spring ? 24 : 21) - near * 5 + random(-2.5, 2.5);
    const swing = random(4.8, 8.9);
    const turn = turnBase + random(0.6, 4.6);
    particle.className = "season-particle";
    if (extraClass) particle.classList.add(extraClass);
    sway.className = "season-sway";
    face.className = "season-face";
    // Interleaved lanes keep coverage across the screen when the narrow layout hides every second particle.
    particle.style.left = `${((i * 13 % count) + random(.08, .92)) / count * 100}%`;
    particle.style.width = `${diameter.toFixed(2)}px`;
    particle.style.opacity = (.48 + near * .50).toFixed(2);
    particle.style.setProperty("--season-travel", `${random(-8, 10).toFixed(2)}vw`);
    particle.style.setProperty("--season-sway", `${(random(.7, 1.6) * diameter * swayScale).toFixed(2)}px`);
    particle.style.setProperty("--season-tilt", `${Math.round(random(-60, 60))}deg`);
    if (pngAtlas && spec) {
      const pct = spec.arts > 1 ? (variant * 100) / (spec.arts - 1) : 0;
      particle.style.setProperty("--season-pos", `${pct.toFixed(4)}% 50%`);
    } else {
      particle.style.setProperty("--season-face", `var(--season-art-${variant})`);
    }
    particle.style.animationDuration = `${fall.toFixed(2)}s`;
    particle.style.animationDelay = `${(-fall * random(0, 1)).toFixed(2)}s`;
    sway.style.animationDuration = `${swing.toFixed(2)}s`;
    sway.style.animationDelay = `${(-swing * random(0, 1)).toFixed(2)}s`;
    face.style.animationDuration = `${turn.toFixed(2)}s`;
    face.style.animationDelay = `${(-turn * random(0, 1)).toFixed(2)}s`;
    if (i % 3 === 0) face.style.animationDirection = "reverse";
    sway.append(face);
    particle.append(sway);
    stage.append(particle);
  }
  return stage;
}
