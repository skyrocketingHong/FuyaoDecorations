import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildNumber, validateRelease } from "./browser-release.mjs";

// Only inspect the two archives just built by this checkout. Test the actual distribution
// layout: a successful source build cannot detect omissions from the npm files list.
export async function verifyArchives(directory, expected) {
  const { name, version } = expected;
  const scratch = await mkdtemp(join(tmpdir(), "fuyao-archives-"));
  try {
    const npm = join(directory, `${name}-${version}.tgz`);
    const browser = join(directory, `${name}-browser-${version}.tgz`);
    assert.ok((await stat(browser)).size <= 32 * 1024 * 1024, "Browser package exceeds the updater limit");
    for (const archive of [npm, browser]) {
      execFileSync("tar", ["-xzf", archive, "-C", scratch]);
    }

    const pkg = join(scratch, "package");
    const metadata = JSON.parse(await readFile(join(pkg, "package.json"), "utf8"));
    assert.equal(metadata.name, name);
    assert.equal(metadata.version, version);
    assert.equal(metadata.private, true);
    assert.equal(buildNumber(metadata), buildNumber(expected));
    assert.equal(metadata.betaFrom, expected.betaFrom);
    for (const entry of Object.values(metadata.exports)) {
      for (const path of typeof entry === "string" ? [entry] : Object.values(entry)) {
        if (!path.includes("*")) assert.ok((await stat(join(pkg, path))).isFile(), path);
      }
    }
    const { effects } = JSON.parse(await readFile(join(pkg, "packs/decoration.seasonal/assets/decorations.json"), "utf8"));
    for (const effect of effects.filter(effect => effect.script)) {
      const { size } = await stat(join(pkg, "dist/frames", effect.id + ".js"));
      assert.ok(size > 0 && size <= 32 * 1024, effect.id);
    }

    const root = join(scratch, version);
    const { files, buildNumber: number, channel } = await validateRelease(root, version);
    assert.equal(number, buildNumber(metadata));
    assert.equal(channel, metadata.betaFrom === undefined ? "release" : "beta");
    const runtime = await import(pathToFileURL(join(root, "index.js")).href);
    assert.deepEqual(runtime.decorationPacks, [{ id: "decoration.seasonal", effects }]);
    for (const api of ["mountDecoration", "mountDecorationStage", "mountDecorationCalendar", "selectDisplayEffects"]) {
      assert.equal(typeof runtime[api], "function", api);
    }
    console.log(`Verified ${name} ${version}: ${effects.length} effects and ${Object.keys(files).length} browser files`);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
