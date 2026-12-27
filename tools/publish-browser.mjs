import { chmod, cp, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { browserContract, isBrowserVersion, validateRelease } from "./browser-release.mjs";

async function installRelease(root, source) {
  const versions = join(root, "versions");
  await mkdir(versions, { recursive: true });
  const stage = await mkdtemp(join(versions, ".install-"));
  try {
    await cp(source, stage, { recursive: true, verbatimSymlinks: true });
    const release = await validateRelease(stage);
    const destination = join(versions, release.version);
    await chmod(stage, 0o755);
    try {
      await rename(stage, destination);
    } catch (error) {
      if (error.code !== "EEXIST" && error.code !== "ENOTEMPTY") throw error;
      const installed = await validateRelease(destination, release.version);
      if (installed.buildNumber !== release.buildNumber || installed.channel !== release.channel ||
          JSON.stringify(installed.files) !== JSON.stringify(release.files)) {
        throw new Error(`Version ${release.version} is already installed with different contents`);
      }
    }
    return release.version;
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

export async function publishBrowser(root, sourceOrVersion, activateOnly = false) {
  root = resolve(root);
  let version;
  if (activateOnly) {
    if (!isBrowserVersion(sourceOrVersion)) throw new Error(`Invalid decoration version: ${sourceOrVersion}`);
    ({ version } = await validateRelease(join(root, "versions", sourceOrVersion), sourceOrVersion));
  } else {
    version = await installRelease(root, resolve(sourceOrVersion));
  }

  const stage = await mkdtemp(join(root, ".activate-"));
  try {
    const pointer = join(stage, "current.json");
    await writeFile(pointer, JSON.stringify({ contract: browserContract, version }) + "\n");
    await chmod(pointer, 0o644);
    await rename(pointer, join(root, "current.json"));
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
  return version;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [directory, selection, version, ...extra] = process.argv.slice(2);
  const activateOnly = selection === "--activate";
  if (!directory || !selection || extra.length || (activateOnly ? !version : version !== undefined)) {
    throw new Error("Usage: node tools/publish-browser.mjs <serving-directory> <release-directory> | <serving-directory> --activate <version>");
  }
  const activated = await publishBrowser(directory, activateOnly ? version : selection, activateOnly);
  console.log(`Active browser decoration release: ${activated}`);
}
