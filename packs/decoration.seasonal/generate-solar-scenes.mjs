import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { effectDirectory } from "../../tools/pack-layout.mjs";
import { solarPackCSS } from "./solar-motion.mjs";
import { springSummer } from "./solar-spring-summer.mjs";
import { autumnWinter } from "./solar-autumn-winter.mjs";

const output = new URL("assets/", import.meta.url);
const scenes = { ...springSummer, ...autumnWinter };
const gradients = {
  wash: '<linearGradient id="wash" x2="100%" y2="18%"><stop stop-color="#83b5b0" stop-opacity="0"/><stop offset=".55" stop-color="#a4c6b6" stop-opacity=".45"/><stop offset="1" stop-color="#769f9b" stop-opacity=".67"/></linearGradient>',
  night: '<linearGradient id="night" x2="92%" y2="0%"><stop stop-color="#78978d" stop-opacity="0"/><stop offset=".64" stop-color="#78978d"/><stop offset="1" stop-color="#597776"/></linearGradient>',
  snowbank: '<linearGradient id="snowbank" x2="100%" y2="10%"><stop stop-color="#adbfbe" stop-opacity="0"/><stop offset=".55" stop-color="#d1ddda"/><stop offset="1" stop-color="#99adb6"/></linearGradient>',
  glow: '<radialGradient id="glow"><stop stop-color="#f0c455" stop-opacity=".9"/><stop offset=".48" stop-color="#e6b548" stop-opacity=".42"/><stop offset="1" stop-color="#eec763" stop-opacity="0"/></radialGradient>',
};

for (const [term, { defs = "", base, detail }] of Object.entries(scenes)) {
  const plates = base + detail;
  const inks = Object.entries(gradients).filter(([id]) => plates.includes(`url(#${id})`)).map(([,markup]) => markup).join("\n");
  // The plain image is the complete print. Fragment viewBoxes at x=360 and
  // x=720 isolate the registered plates for hosts that animate a detail.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 155">
<defs>
<clipPath id="term-frame" clipPathUnits="userSpaceOnUse"><rect width="360" height="155"/></clipPath>
${inks}
${defs}
<g id="term-base" clip-path="url(#term-frame)">${base}</g>
<g id="term-detail" clip-path="url(#term-frame)">${detail}</g>
</defs>
<g><use href="#term-base"/><use href="#term-detail"/></g>
<g transform="translate(360 0)"><use href="#term-base"/></g>
<g transform="translate(720 0)"><use href="#term-detail"/></g>
</svg>
`;
  // Each solar term keeps its files in its own directory below assets/solar/.
  const directory = new URL(`${effectDirectory(`solar-${term}`)}/`, output);
  mkdirSync(directory, { recursive: true });
  if (!existsSync(new URL(`solar-${term}.png`, directory))) {
    if (Buffer.byteLength(svg) > 16 * 1024) throw new Error(`Solar illustration exceeds the package limit: ${term}`);
    writeFileSync(new URL(`solar-${term}.svg`, directory), svg);
  }
  writeFileSync(new URL(`solar-${term}.css`, directory), solarPackCSS(term));
}
