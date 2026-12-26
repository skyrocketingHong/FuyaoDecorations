import { mkdir, readFile, writeFile, copyFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import postcss from "postcss";
import { frameSides, listPackAssets, readPackAssets } from "./pack-layout.mjs";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);
await mkdir(dist, { recursive: true });
const read = file => readFile(new URL(file, root), "utf8");
const assets = [];
const layers = [];
const sceneLayers = [];
const frameLayers = [];
const ids = new Set();
// The browser archive relocates this stylesheet and isolated frames allow only inline data images.
const evergreen = "packs/decoration.seasonal/assets/season/winter/snowfall-evergreen.svg";
const perimeter = (await read("src/perimeter.css")).replace(`../${evergreen}`,
  `data:image/svg+xml;base64,${Buffer.from(await read(evergreen)).toString("base64")}`);
await writeFile(new URL("perimeter.css", dist), perimeter);
let stylesheet = await read("src/layer.css") + "\n" + await read("src/snow.css") + "\n" + perimeter;

// One effect stylesheet is the source for both the signed robot frame and the ordinary application layer.
function scopedStyle(source, id) {
  const scope = `.fuyao-decoration[data-fuyao-effect="${id}"]`;
  const css = postcss.parse(source);
  css.walkRules(rule => {
    if (rule.parent.type === "atrule" && rule.parent.name.endsWith("keyframes")) return;
    rule.selectors = rule.selectors.map(selector => {
      if (/^body\b/.test(selector)) return selector.replace(/^body/, scope);
      if (/^html\[/.test(selector)) return selector.replace(/^(html\[[^\]]+\])/, `$1 ${scope}`);
      return `${scope} ${selector}`;
    });
  });
  return css.toString();
}

const id = "decoration.seasonal";
const directory = `packs/${id}/assets`;
const { effects } = JSON.parse(await read(`${directory}/decorations.json`));
// Every entry is one file below the assets folder, at a directory that names its effect (pack-layout.mjs).
const assetEntries = await listPackAssets(new URL(directory, root));
const packFiles = readPackAssets(effects, assetEntries);
for (const effect of effects) {
  if (!/^[a-z][a-z0-9-]*$/.test(effect.id) || ids.has(effect.id)) throw new Error(`Invalid or duplicate effect: ${effect.id}`);
  ids.add(effect.id);
  const files = packFiles.get(effect.id);
  const url = name => `new URL(${JSON.stringify(`../${directory}/${files.get(name)}?no-inline`)}, import.meta.url).href`;
  if (effect.illustration) {
    const hasPng = files.has(`${effect.id}.png`);
    const hasSvg = files.has(`${effect.id}.svg`);
    if (hasPng === hasSvg) throw new Error(`Illustration must provide exactly one of .png or .svg: ${effect.id}`);
    const still = `${effect.id}.${hasPng ? "png" : "svg"}`;
    assets.push(`  [${JSON.stringify(effect.id)}, () => ${url(still)}]`);
    const prefix = `${effect.id}-`;
    const extraPngs = hasPng
      ? [...files.keys()].filter(name => name.startsWith(prefix) && name.endsWith(".png") &&
        !frameSides.includes(name.slice(prefix.length, -4)))
      : [];
    const base = `${effect.id}-base.png`;
    const detail = `${effect.id}-detail.png`;
    const hasBase = files.has(base);
    const hasDetail = files.has(detail);
    if (hasBase && hasDetail && extraPngs.length === 2) {
      layers.push(`  [${JSON.stringify(effect.id)}, () => ({ base: ${url(base)}, detail: ${url(detail)} })]`);
    } else if (extraPngs.length > 0) {
      if (hasBase !== hasDetail && extraPngs.length <= 2) {
        throw new Error(`Incomplete PNG animation layer pair: ${effect.id}`);
      }
      const entries = extraPngs.map(name => {
        const layerKey = name.slice(prefix.length, -4);
        return `${JSON.stringify(layerKey)}: ${url(name)}`;
      });
      sceneLayers.push(`  [${JSON.stringify(effect.id)}, () => ({ ${entries.join(", ")} })]`);
    }
  }
  // Each effect carries the perimeter plates it has artwork for, with or without an illustration.
  const plates = frameSides.filter(side => files.has(`${effect.id}-${side}.png`));
  if (plates.length > 0) {
    frameLayers.push(`  [${JSON.stringify(effect.id)}, () => ({ ${plates.map(side => `${JSON.stringify(side)}: ${url(`${effect.id}-${side}.png`)}`).join(", ")} })]`);
  }
  if (effect.presentation !== "snow") stylesheet += "\n" + scopedStyle(await read(`${directory}/${files.get(`${effect.id}.css`)}`), effect.id);
}
await writeFile(new URL("style.css", dist), stylesheet);
for (const sheet of ["snow.css", "calendar-widget.css"]) {
  await copyFile(new URL(`src/${sheet}`, root), new URL(sheet, dist));
}
await writeFile(new URL("pack-data.js", dist), `// Generated from the seasonal decoration manifest.\nexport const packs = ${JSON.stringify([{ id, effects }])};\nconst artwork = new Map([\n${assets.join(",\n")}\n]);\nconst layerArtwork = new Map([\n${layers.join(",\n")}\n]);\nconst sceneLayerArtwork = new Map([\n${sceneLayers.join(",\n")}\n]);\nconst frameLayerArtwork = new Map([\n${frameLayers.join(",\n")}\n]);\nexport const artworkURL = id => artwork.get(id)?.();\nexport const artworkLayers = id => layerArtwork.get(id)?.();\nexport const artworkSceneLayers = id => sceneLayerArtwork.get(id)?.();\nexport const artworkFrameLayers = id => frameLayerArtwork.get(id)?.();\n`);

// Frame entries ship as standalone scripts for hosts that run one effect inside an isolated frame.
// Hosts admit at most 32 KiB of text that the HTML parser passes through unchanged up to the
// closing tag they write: no control characters, no closing tag, and no comment opener followed
// by a script opener, which keeps the appended closing tag inside the script.
const frames = new URL("dist/frames/", root);
await rm(frames, { recursive: true, force: true });
for (const effect of effects.filter(effect => effect.script)) {
  const output = new URL(`${effect.id}.js`, frames);
  await build({
    entryPoints: [fileURLToPath(new URL(`src/entries/${effect.id}.ts`, root))],
    outfile: fileURLToPath(output), bundle: true, minify: true, format: "iife", target: "es2022",
    legalComments: "none", loader: { ".css": "text" }, logLevel: "error",
  });
  const text = await readFile(output, "utf8");
  if (!text.length || text.length > 32 * 1024 || /[\u0000-\u0008\u000b-\u001f\u007f]|<\/script|<!--[\s\S]*<script/i.test(text)) {
    throw new Error(`Invalid frame entry: ${effect.id}`);
  }
}
