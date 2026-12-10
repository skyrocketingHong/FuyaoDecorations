// Pivots are in the artwork's 360 × 155 coordinate system, or percentage coordinates for PNG artwork.
const motions = {
  lichun: ["flight", 10.0, 17.51, 10.8, true],
  yushui: ["swim", 15.0, 68.05, 9.6, true],
  jingzhe: ["flutter", 12.01, 27.27, 5.4, true],
  chunfen: ["kite", 14.51, 22.39, 7.8, true],
  qingming: ["boat", 15.0, 84.84, 9.2, true],
  guyu: ["flight", 12.57, 16.75, 11.3, true],
  lixia: ["hover", 10.14, 15.54, 5.8, true],
  xiaoman: ["flutter", 10.76, 25.12, 6.4, true],
  mangzhong: ["step", 13.54, 43.02, 13.2, true],
  xiazhi: ["perch", 72.78, 55.58, 6.8, true],
  xiaoshu: ["firefly", 12.92, 25.68, 7.6, true],
  dashu: ["hover", 10.62, 16.49, 5.4, true],
  liqiu: ["leaf", 11.46, 31.57, 9.3, true],
  chushu: ["boat", 17.85, 55.64, 10.6, true],
  bailu: ["dew", 27.92, 56.23, 8.3, true],
  qiufen: ["flight", 16.53, 23.09, 13, true],
  hanlu: ["step", 17.36, 69.3, 8.8, true],
  shuangjiang: ["leaf", 11.39, 29.12, 10.2, true],
  lidong: ["flight", 11.11, 28.87, 9.4, true],
  xiaoxue: ["snow", 16.25, 29.65, 8.6, true],
  daxue: ["step", 8.12, 64.81, 15.2, true],
  dongzhi: ["steam", 74.79, 27.17, 6.7, true],
  xiaohan: ["perch", 56.81, 56.58, 7.3, true],
  dahan: ["perch", 13.75, 88.22, 10.8, true],
};

const keyframes = {
  flight: `
  0% { transform: translate(2%, 2%) rotate(2deg); opacity: 0; }
  17% { opacity: 1; }
  45% { transform: translate(-1%, -2%) rotate(-4deg); }
  77% { opacity: 1; }
  100% { transform: translate(-7%, -4%) rotate(-1deg); opacity: 0; }`,
  swim: `
  0%, 100% { transform: translate(0, 0) rotate(0); }
  32% { transform: translate(-1.8%, .8%) rotate(-2deg); }
  66% { transform: translate(-3.6%, -.8%) rotate(.8deg); }`,
  flutter: `
  0%, 100% { transform: translate(0, 0) rotate(-2deg) scaleX(.94); }
  22% { transform: translate(-.7%, -1.7%) rotate(4deg) scaleX(.72); }
  44% { transform: translate(-1.8%, -3%) rotate(-4deg) scaleX(1); }
  62% { transform: translate(-2.1%, -2%) rotate(3deg) scaleX(.76); }
  83% { transform: translate(-.8%, -.5%) rotate(.5deg) scaleX(1); }`,
  kite: `
  0%, 100% { transform: translate(0, 0) rotate(-2deg); }
  36% { transform: translate(1.2%, -2.5%) rotate(6deg); }
  62% { transform: translate(1.6%, -2.1%) rotate(3deg); }
  80% { transform: translate(.2%, -.7%) rotate(-3deg); }`,
  boat: `
  0%, 100% { transform: translate(0, 0) rotate(0); }
  29% { transform: translate(-.75%, .65%) rotate(-1.35deg); }
  63% { transform: translate(-1.65%, -.35%) rotate(.6deg); }
  82% { transform: translate(-.7%, -.45%) rotate(.8deg); }`,
  step: `
  0%, 18% { transform: translate(-1.7%, 0); opacity: 0; }
  30% { opacity: 1; transform: translate(-1.2%, -.45%) rotate(.45deg); }
  45% { transform: translate(-.4%, 0) rotate(-.4deg); }
  57% { transform: translate(.4%, -.45%) rotate(.45deg); }
  73% { transform: translate(1.3%, 0) rotate(-.3deg); opacity: 1; }
  94%, 100% { transform: translate(2.3%, -.2%); opacity: 0; }`,
  perch: `
  0%, 26%, 76%, 100% { transform: rotate(0); }
  41% { transform: rotate(2.1deg); }
  55% { transform: rotate(1.4deg); }
  66% { transform: rotate(-.8deg); }`,
  hover: `
  0%, 100% { transform: translate(0, 0) rotate(0); }
  21% { transform: translate(-1.1%, -1.5%) rotate(-4deg); }
  47% { transform: translate(-.8%, -1.9%) rotate(1deg); }
  69% { transform: translate(.7%, -.8%) rotate(3deg); }
  84% { transform: translate(.4%, .2%) rotate(-1deg); }`,
  firefly: `
  0%, 100% { transform: translate(0, 0); opacity: .3; }
  26% { transform: translate(-1.8%, -3%); opacity: .84; }
  54% { transform: translate(1%, -5%); opacity: 1; }
  72% { transform: translate(2%, -2%); opacity: .46; }`,
  leaf: `
  0% { transform: translate(1%, -4%) rotate(-14deg); opacity: 0; }
  17% { opacity: 1; }
  39% { transform: translate(-1.7%, -.6%) rotate(9deg); }
  65% { transform: translate(-.9%, 2.7%) rotate(-6deg); opacity: .95; }
  100% { transform: translate(-3.2%, 6%) rotate(13deg); opacity: 0; }`,
  dew: `
  0% { transform: scale(.82); opacity: 0; }
  27% { opacity: 1; transform: scale(.97); }
  70% { transform: translateY(.15%) scale(.98, 1.03); opacity: 1; }
  79% { transform: translateY(.65%) scale(.93, 1.08); }
  92%, 100% { transform: translateY(6%) scale(.88); opacity: 0; }`,
  snow: `
  0% { transform: translate(1%, -5%) rotate(-8deg); opacity: 0; }
  22% { opacity: .96; }
  50% { transform: translate(-.7%, .1%) rotate(5deg); }
  72% { opacity: .88; }
  100% { transform: translate(1.7%, 6%) rotate(-4deg); opacity: 0; }`,
  steam: `
  0% { transform: translateY(1.8%) scale(.94); opacity: 0; }
  27% { opacity: .78; }
  53% { transform: translate(-.4%, -1.5%) scale(1.01); opacity: .95; }
  100% { transform: translate(.8%, -5%) scale(1.07); opacity: 0; }`,
};

const width = "clamp(196px, 23vw, 398px)";
const frames = (name) => `@keyframes term-${name} {${keyframes[name]}\n}`;
const animation = ([name, x, y, duration, percent]) =>
  `transform-origin: ${(percent ? x : 100 * x / 360).toFixed(2)}% ${(percent ? y : 100 * y / 155).toFixed(2)}%;\n  animation: term-${name} ${duration}s ease-in-out -${(duration * .36).toFixed(1)}s infinite;`;

// Installed robot packs render in an isolated frame. Older hosts show the composite image.
export function solarPackCSS(term) {
  const motion = motions[term];
  return `.decoration-illustration, .term-base, .term-detail {
  position: absolute; right: 0; bottom: 0; width: ${width}; height: auto;
}
@media (prefers-reduced-motion: no-preference) {
  [data-term-views] .decoration-illustration { display: none; }
  [data-term-views] :is(.term-base, .term-detail) { display: block; }
  .term-detail { ${animation(motion)} }
}
${frames(motion[0])}\n`;
}

// The standalone React and Svelte overlays use the same view boxes and keyframes.
export function solarWebCSS() {
  const selectors = Object.entries(motions).map(([term, motion]) =>
    `  [data-effect="solar-${term}"] .term-detail { ${animation(motion)} }`);
  return `/* Generated from decoration.seasonal/solar-motion.mjs. */
.solar-term-scene { position: absolute; right: 0; bottom: 0; width: ${width}; }
.solar-term-scene img { width: 100%; height: auto; display: block; }
.solar-term-scene img[hidden] { display: none; }
.solar-term-scene .term-detail { position: absolute; inset: 0; }
@media (prefers-reduced-motion: no-preference) {
  .solar-term-scene .term-still { display: none; }
  .solar-term-scene :is(.term-base, .term-detail)[hidden] { display: block; }
${selectors.join("\n")}
}
${Object.keys(keyframes).map(frames).join("\n")}
:where(.platform-decoration[data-paused], html[data-motion-paused="true"]) .solar-term-scene .term-detail {
  animation-play-state: paused;
}\n`;
}
