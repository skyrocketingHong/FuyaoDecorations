import { build } from "esbuild";
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { decorationPacks } from "../dist/catalog.js";
import { browserContract, digestFiles, framePlates, isBrowserVersion } from "./browser-release.mjs";

const project = new URL("../", import.meta.url);
const source = path => fileURLToPath(new URL(path, project));
const read = path => readFile(source(path), "utf8");

export async function buildBrowser(directory, version) {
  if (!isBrowserVersion(version)) throw new Error(`Invalid decoration version: ${version}`);
  await mkdir(directory, { recursive: true });

  // Keep the compiled module one directory below the package root, as in the
  // npm build, so new URL("../packs/…", import.meta.url) stays version-relative.
  await build({
    entryPoints: [source("dist/browser.js")],
    outfile: join(directory, "runtime", "index.js"),
    platform: "browser",
    format: "esm",
    target: "es2022",
    bundle: true,
    minify: true,
  });
  await writeFile(join(directory, "index.js"), 'export * from "./runtime/index.js";\n');
  await writeFile(join(directory, "style.css"), (await read("dist/style.css")) + "\n" + (await read("dist/calendar-widget.css")));

  for (const { id, effects } of decorationPacks) {
    const assets = `packs/${id}/assets`;
    const destination = join(directory, assets);
    await mkdir(destination, { recursive: true });
    const entries = (await readdir(source(assets))).sort();
    for (const effect of effects) {
      // Perimeter plates ship with their effect, also when it has no illustration of its own.
      const plates = framePlates(effect.id, entries);
      if (!effect.illustration) {
        for (const file of plates) {
          await cp(source(`${assets}/${file}`), join(destination, file));
        }
        continue;
      }
      const prefix = `${effect.id}-`;
      const files = entries.filter(
        name => name === `${effect.id}.png` || name === `${effect.id}.svg` || (name.startsWith(prefix) && name.endsWith(".png")),
      );
      if (files.length === 0) throw new Error(`Missing illustration assets for browser release: ${effect.id}`);
      for (const file of files) {
        await cp(source(`${assets}/${file}`), join(destination, file));
      }
    }
  }
  await cp(source("NOTICE.md"), join(directory, "NOTICE.md"));
  await cp(source("licenses/"), join(directory, "licenses"), { recursive: true });

  const release = { contract: browserContract, version, files: await digestFiles(directory) };
  await writeFile(join(directory, "release.json"), JSON.stringify(release, null, 2) + "\n");
}

if (process.argv[1] && source("tools/build-browser.mjs") === process.argv[1]) {
  const { version } = JSON.parse(await read("package.json"));
  const output = source("browser-dist/");
  await mkdir(output, { recursive: true });
  const stage = await mkdtemp(join(output, ".build-"));
  const destination = join(output, version);
  try {
    await buildBrowser(stage, version);
    await rm(destination, { recursive: true, force: true });
    await rename(stage, destination);
    console.log(`Browser decoration release: ${destination}`);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}
