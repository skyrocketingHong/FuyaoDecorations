import { readdir } from "node:fs/promises";
import { basename, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// The files of an effect sit in one directory of a pack's assets folder, three kinds of directory
// deep. The top level is the frame tier of the effect; below it comes the season, the solar term or
// the festival effect. decorations.json stays at the root of assets.
export const frameSides = ["top", "left", "right", "bottom"];
const seasons = { "spring-blossoms": "spring", "summer-pond": "summer", "autumn-leaves": "autumn", snowfall: "winter" };

/** The files below a pack's assets folder, as paths relative to it, with forward slashes. */
export async function listPackAssets(directory) {
  const root = directory instanceof URL ? directory : pathToFileURL(directory.endsWith("/") ? directory : `${directory}/`);
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries.filter(entry => entry.isFile())
    .map(entry => relative(fileURLToPath(root), join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

/** The directory below a pack's assets folder that holds every file of one effect. */
export function effectDirectory(id) {
  if (id in seasons) return `season/${seasons[id]}`;
  if (id.startsWith("solar-")) return `solar/${id.slice("solar-".length)}`;
  return `festival/${id}`;
}

/** Whether a file name belongs to an effect: its stylesheet, illustration, frame entry or a `-` layer. */
export const isEffectFile = (id, name) => name === `${id}.png` || name === `${id}.svg` || name === `${id}.css` ||
  name === `${id}.js` || name.startsWith(`${id}-`);

/** The files of one effect among the entries of a pack's assets folder, at whatever directory they sit. */
export function effectFiles(id, entries) {
  return entries.filter(entry => isEffectFile(id, basename(entry)));
}

/**
 * Read the assets folder of a pack the way the build and the consumers do: every entry is one file
 * below assets/, its base name names its effect, and that effect keeps all of its files in its own
 * directory. A base name shared by two directories, or a file outside the directory of its effect,
 * would make a consumer that resolves assets by base name read the wrong file.
 */
export function readPackAssets(effects, entries) {
  const files = new Map();
  for (const entry of entries) {
    const name = basename(entry);
    if (name === "decorations.json") continue;
    if (files.has(name)) throw new Error(`Duplicate pack asset: ${name}`);
    files.set(name, entry);
  }
  const of = new Map();
  for (const { id } of effects) {
    const directory = `${effectDirectory(id)}/`;
    const owned = effectFiles(id, entries);
    for (const entry of owned) {
      if (!entry.startsWith(directory)) throw new Error(`Asset of ${id} outside ${directory}: ${entry}`);
    }
    of.set(id, new Map(owned.map(entry => [basename(entry), entry])));
  }
  for (const [name, entry] of files) {
    if (![...of.values()].some(list => list.has(name))) throw new Error(`Pack asset belongs to no effect: ${entry}`);
  }
  return of;
}
