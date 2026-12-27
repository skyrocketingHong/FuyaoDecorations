import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { basename, join, relative, sep } from "node:path";
import { frameSides } from "./pack-layout.mjs";

export const browserContract = "fuyao.decorations.browser/v1";
const versionPattern = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;

/** The perimeter plates an effect has among the entries of a pack's assets folder, wherever they sit. */
export function framePlates(id, entries) {
  return frameSides.map(side => entries.find(entry => basename(entry) === `${id}-${side}.png`))
    .filter(entry => entry !== undefined);
}

export function isBrowserVersion(value) {
  return typeof value === "string" && value.trim() === value && versionPattern.test(value);
}

function trainFor(version) {
  if (!isBrowserVersion(version)) throw new Error("Expected a stable Y.M.P version");
  const [year, minor] = version.split(".").map(BigInt);
  let letters = "";
  for (let n = minor + 1n; n > 0n; n = (n - 1n) / 26n) {
    letters = String.fromCharCode(65 + Number((n - 1n) % 26n)) + letters;
  }
  if (year < 27n) throw new Error("Build Trains start with year 27");
  return String(year - 26n) + letters;
}

export function buildNumber({ version, buildTrain, build, betaFrom }) {
  if (buildTrain !== trainFor(version)) {
    throw new Error(`Incorrect Build Train for ${version}: ${buildTrain}`);
  }
  if (!Number.isSafeInteger(build) || build < 1 ||
      (betaFrom !== undefined && (!Number.isSafeInteger(betaFrom) || betaFrom < 1 || betaFrom > build))) {
    throw new Error("Expected a positive build serial and a valid Beta baseline");
  }
  return buildTrain + (betaFrom === undefined ? "" : "9") + build;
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
  const { version, buildNumber: number, channel } = manifest;
  // Legacy archives have neither field. Reject partial or inconsistent metadata.
  if (number !== undefined || channel !== undefined) {
    const prefix = trainFor(version) + (channel === "beta" ? "9" : "");
    if (!["release", "beta"].includes(channel) || typeof number !== "string" || !number.startsWith(prefix) ||
        !/^[1-9]\d*$/.test(number.slice(prefix.length)) || !Number.isSafeInteger(Number(number.slice(prefix.length)))) {
      throw new Error("Invalid browser build metadata");
    }
  }
  return { version, buildNumber: number, channel, files: actual };
}
