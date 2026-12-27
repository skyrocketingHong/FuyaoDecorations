import { build } from "esbuild";
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { decorationPacks } from "../dist/catalog.js";
import { browserContract, buildNumber, digestFiles, framePlates } from "./browser-release.mjs";
import { effectFiles, listPackAssets } from "./pack-layout.mjs";

const project = new URL("../", import.meta.url);
const source = path => fileURLToPath(new URL(path, project));
const read = path => readFile(source(path), "utf8");

export async function buildBrowser(directory, metadata) {
  const { version, betaFrom } = metadata;
  const number = buildNumber(metadata);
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
    // The entries keep the directory of their effect, so the release mirrors the pack (see pack-layout.mjs).
    const entries = await listPackAssets(source(assets));
    const copy = async file => {
      await mkdir(dirname(join(destination, file)), { recursive: true });
      await cp(source(`${assets}/${file}`), join(destination, file));
    };
    for (const effect of effects) {
      // Perimeter plates ship with their effect, also when it has no illustration of its own.
      const plates = framePlates(effect.id, entries);
      if (!effect.illustration) {
        for (const file of plates) await copy(file);
        continue;
      }
      const pictures = effectFiles(effect.id, entries).filter(name => name.endsWith(".png") || name.endsWith(".svg"));
      if (pictures.length === 0) throw new Error(`Missing illustration assets for browser release: ${effect.id}`);
      for (const file of pictures) await copy(file);
    }
  }
  await cp(source("NOTICE.md"), join(directory, "NOTICE.md"));
  await cp(source("licenses/"), join(directory, "licenses"), { recursive: true });

  const release = {
    contract: browserContract, version, buildNumber: number,
    channel: betaFrom === undefined ? "release" : "beta", files: await digestFiles(directory),
  };
  await writeFile(join(directory, "release.json"), JSON.stringify(release, null, 2) + "\n");
}

if (process.argv[1] && source("tools/build-browser.mjs") === process.argv[1]) {
  const metadata = JSON.parse(await read("package.json"));
  const { version } = metadata;
  const output = source("browser-dist/");
  await mkdir(output, { recursive: true });
  const stage = await mkdtemp(join(output, ".build-"));
  const destination = join(output, version);
  try {
    await buildBrowser(stage, metadata);
    await rm(destination, { recursive: true, force: true });
    await rename(stage, destination);
    console.log(`Browser decoration release: ${destination}`);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}
