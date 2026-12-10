import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile, copyFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import postcss from "postcss";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);
await mkdir(dist, { recursive: true });
const read = file => readFile(new URL(file, root), "utf8");
const assets = [];
const layers = [];
const sceneLayers = [];
const frameLayers = [];
const ids = new Set();
// Perimeter plates are keyed by side. The same suffixes never name an animation or scene layer.
const frameSides = ["top", "left", "right", "bottom"];
let stylesheet = await read("src/layer.css") + "\n" + await read("src/snow.css") + "\n" + await read("src/perimeter.css");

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
const assetEntries = (await readdir(new URL(directory, root))).sort();
const { effects } = JSON.parse(await read(`${directory}/decorations.json`));
for (const effect of effects) {
  if (!/^[a-z][a-z0-9-]*$/.test(effect.id) || ids.has(effect.id)) throw new Error(`Invalid or duplicate effect: ${effect.id}`);
  ids.add(effect.id);
  if (effect.illustration) {
    const pngPath = `${directory}/${effect.id}.png`;
    const svgPath = `${directory}/${effect.id}.svg`;
    const hasPng = existsSync(new URL(pngPath, root));
    const hasSvg = existsSync(new URL(svgPath, root));
    if (hasPng === hasSvg) throw new Error(`Illustration must provide exactly one of .png or .svg: ${effect.id}`);
    const path = hasPng ? pngPath : svgPath;
    await readFile(new URL(path, root));
    assets.push(`  [${JSON.stringify(effect.id)}, () => new URL(${JSON.stringify("../" + path + "?no-inline")}, import.meta.url).href]`);
    const prefix = `${effect.id}-`;
    const extraPngs = hasPng
      ? assetEntries.filter(name => name.startsWith(prefix) && name.endsWith(".png") &&
        !frameSides.includes(name.slice(prefix.length, -4)))
      : [];
    const basePath = `${directory}/${effect.id}-base.png`;
    const detailPath = `${directory}/${effect.id}-detail.png`;
    const hasBase = existsSync(new URL(basePath, root));
    const hasDetail = existsSync(new URL(detailPath, root));
    if (hasBase && hasDetail && extraPngs.length === 2) {
      layers.push(`  [${JSON.stringify(effect.id)}, () => ({ base: new URL(${JSON.stringify("../" + basePath + "?no-inline")}, import.meta.url).href, detail: new URL(${JSON.stringify("../" + detailPath + "?no-inline")}, import.meta.url).href })]`);
    } else if (extraPngs.length > 0) {
      if (hasBase !== hasDetail && extraPngs.length <= 2) {
        throw new Error(`Incomplete PNG animation layer pair: ${effect.id}`);
      }
      const entries = extraPngs.map(name => {
        const layerKey = name.slice(prefix.length, -4);
        return `${JSON.stringify(layerKey)}: new URL(${JSON.stringify(`../${directory}/${name}?no-inline`)}, import.meta.url).href`;
      });
      sceneLayers.push(`  [${JSON.stringify(effect.id)}, () => ({ ${entries.join(", ")} })]`);
    }
  }
  // Each effect carries the perimeter plates it has artwork for, with or without an illustration.
  const plates = frameSides.filter(side => assetEntries.includes(`${effect.id}-${side}.png`));
  if (plates.length > 0) {
    frameLayers.push(`  [${JSON.stringify(effect.id)}, () => ({ ${plates.map(side =>
      `${JSON.stringify(side)}: new URL(${JSON.stringify(`../${directory}/${effect.id}-${side}.png?no-inline`)}, import.meta.url).href`).join(", ")} })]`);
  }
  if (effect.presentation !== "snow") stylesheet += "\n" + scopedStyle(await read(`${directory}/${effect.id}.css`), effect.id);
}
await writeFile(new URL("style.css", dist), stylesheet);
for (const sheet of ["snow.css", "perimeter.css", "calendar-widget.css"]) {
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
