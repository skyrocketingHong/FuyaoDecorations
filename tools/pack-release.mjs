import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyArchives } from "./verify-archives.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = join(root, "dist");
const metadata = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const { name, version } = metadata;
const browserName = `${name}-browser`;
const npmArchive = `${name}-${version}.tgz`;
const browserArchive = `${browserName}-${version}.tgz`;

await mkdir(dist, { recursive: true });
const stage = await mkdtemp(join(dist, ".pack-"));
try {
  // npm run pack has already built the package through prepack.
  execFileSync(process.execPath, [process.env.npm_execpath, "pack", "--ignore-scripts", "--pack-destination", stage, "--quiet"], {
    cwd: root,
    stdio: "inherit",
  });

  const { buildBrowser } = await import("./build-browser.mjs");
  await buildBrowser(join(stage, version), metadata);
  execFileSync("tar", ["-czf", join(stage, browserArchive), "-C", stage, version], {
    env: { ...process.env, COPYFILE_DISABLE: "1" },
    stdio: "inherit",
  });

  await verifyArchives(stage, metadata);
  for (const archive of [npmArchive, browserArchive]) {
    await rename(join(stage, archive), join(dist, archive));
  }

  for (const entry of await readdir(dist, { withFileTypes: true })) {
    const match = /^(.+)-(\d+\.\d+\.\d+)\.tgz$/.exec(entry.name);
    if (entry.isFile() && match && [name, browserName].includes(match[1]) && match[2] !== version) {
      await rm(join(dist, entry.name), { force: true });
    }
  }

  console.log(`Archives: dist/${npmArchive}, dist/${browserArchive}`);
} finally {
  await rm(stage, { recursive: true, force: true });
}
