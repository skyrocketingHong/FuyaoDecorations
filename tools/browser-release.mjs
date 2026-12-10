import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

export const browserContract = "fuyao.decorations.browser/v1";
const versionPattern = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
const frameSides = ["top", "left", "right", "bottom"];

/** The perimeter plates an effect has among the pack's asset entries. */
export function framePlates(id, entries) {
  return frameSides.map(side => `${id}-${side}.png`).filter(name => entries.includes(name));
}

export function isBrowserVersion(value) {
  return typeof value === "string" && value.trim() === value && versionPattern.test(value);
}

export async function digestFiles(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    const path = join(entry.parentPath, entry.name);
    const name = relative(directory, path).split(sep).join("/");
    if (!entry.isFile()) throw new Error(`Unsupported release entry: ${name}`);
    if (name === "release.json") continue;
    files.push(name);
  }
  const digests = await Promise.all(files.sort().map(async name => [
    name, createHash("sha256").update(await readFile(join(directory, name))).digest("hex"),
  ]));
  return Object.fromEntries(digests);
}

export async function validateRelease(directory, expectedVersion) {
  const manifest = JSON.parse(await readFile(join(directory, "release.json"), "utf8"));
  if (manifest?.contract !== browserContract || !isBrowserVersion(manifest.version) || (expectedVersion && manifest.version !== expectedVersion)) {
    throw new Error("Invalid browser decoration release manifest");
  }
  const actual = await digestFiles(directory);
  if (!manifest.files || Object.keys(manifest.files).length !== Object.keys(actual).length ||
      !["index.js", "runtime/index.js", "style.css"].every(file => Object.hasOwn(actual, file)) ||
      Object.entries(actual).some(([file, checksum]) => manifest.files[file] !== checksum)) {
    throw new Error(`Incomplete or changed browser decoration release: ${manifest.version}`);
  }
  return { version: manifest.version, files: actual };
}
