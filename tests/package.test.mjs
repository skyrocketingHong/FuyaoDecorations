import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "postcss";
import { decorationPacks } from "../dist/catalog.js";
import { artworkFrameLayers } from "../dist/pack-data.js";
import { effectDirectory } from "../tools/pack-layout.mjs";

test("standalone npm tarball includes the full signed-pack source layout and calendar exports", t => {
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  const stage = mkdtempSync(join(cwd, "dist", ".pack-test-"));
  const archive = join(cwd, "dist", `archive${basename(stage)}.tgz`);
  t.after(() => {
    rmSync(stage, { recursive: true, force: true });
    rmSync(archive, { force: true });
  });
  writeFileSync(join(stage, "runtime.js"), "");
  writeFileSync(archive, "");
  const [packed] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--ignore-scripts", "--json"], { cwd, encoding: "utf8" }));
  const files = new Set(packed.files.map(file => file.path));
  assert.ok([...files].every(file => !file.endsWith(".tgz") && !file.startsWith("dist/.pack-")));
  assert.ok([...files].filter(file => file.startsWith("packs/")).every(file => file.startsWith("packs/decoration.seasonal/")));
  for (const { id, effects } of decorationPacks) {
    const location = `packs/${id}/assets/`;
    assert.ok(files.has(location + "decorations.json"));
    // Every file of an effect sits in the directory of that effect, and each base name occurs once.
    const at = name => [...files].filter(file => file.startsWith(location) && basename(file) === name);
    const only = name => {
      const found = at(name);
      assert.equal(found.length, 1, `${name} in the tarball`);
      return found[0];
    };
    for (const effect of effects) {
      const directory = `${location}${effectDirectory(effect.id)}/`;
      assert.ok(only(`${effect.id}.css`).startsWith(directory), `${effect.id}.css sits outside ${directory}`);
      if (effect.illustration) {
        const hasPng = at(`${effect.id}.png`).length === 1;
        const hasSvg = at(`${effect.id}.svg`).length === 1;
        assert.notEqual(hasPng, hasSvg, effect.id);
        if (effect.id === "summer-pond") {
          for (const layer of ["base", "ripples", "koi", "leaves", "flowers", "splash", "frog", "frog-air", "dragonfly", "wings"]) {
            assert.ok(only(`summer-pond-${layer}.png`).startsWith(directory), layer);
          }
        } else {
          const base = at(`${effect.id}-base.png`).length;
          const detail = at(`${effect.id}-detail.png`).length;
          assert.equal(base, detail, effect.id);
        }
      }
      // Only an effect that declares a script ships a frame entry.
      if (effect.script) assert.ok(files.has(`dist/frames/${effect.id}.js`), effect.id);
      // Every perimeter plate the registry points at is inside the tarball, and no unregistered plate ships.
      const shipped = ["top", "left", "right", "bottom"].filter(side => at(`${effect.id}-${side}.png`).length > 0);
      assert.deepEqual(shipped, Object.keys(artworkFrameLayers(effect.id) ?? {}), effect.id);
      for (const side of shipped) assert.ok(only(`${effect.id}-${side}.png`).startsWith(directory), `${effect.id}-${side}.png`);
    }
    assert.deepEqual([...files].filter(file => file.startsWith("dist/frames/")).sort(),
      effects.filter(effect => effect.script).map(effect => `dist/frames/${effect.id}.js`).sort());
    // Nothing of the pack ships outside the directory of an effect, apart from the catalog.
    assert.deepEqual([...files].filter(file => file.startsWith(location) &&
      file.slice(location.length).split("/").length !== 3 && file !== location + "decorations.json"), []);
  }
  for (const file of ["calendar-widget.js", "calendar-widget.d.ts", "calendar-widget.css", "style.css", "perimeter.js", "perimeter.d.ts", "perimeter.css", "display.js", "display.d.ts"]) {
    assert.ok(files.has("dist/" + file));
  }
});

test("Santa's sleigh repeats its flyover in the pack and app styles", () => {
  for (const [path, selector] of [
    ["../packs/decoration.seasonal/assets/festival/santa-flight/santa-flight.css", ".decoration-illustration"],
    ["../dist/style.css", '.fuyao-decoration[data-fuyao-effect="santa-flight"] .decoration-illustration'],
  ]) {
    const css = parse(readFileSync(new URL(path, import.meta.url), "utf8"));
    const canAnimate = css.nodes.find(node => node.type === "atrule" &&
      node.name === "media" && node.params === "(prefers-reduced-motion: no-preference)" &&
      node.nodes.some(rule => rule.selector === selector && rule.nodes.some(decl => decl.prop === "animation")));
    assert.ok(canAnimate, path);
    const effect = canAnimate.nodes.find(rule => rule.selector === selector && rule.nodes.some(decl => decl.prop === "animation"));
    const cycle = effect.nodes.find(decl => decl.prop === "--sleigh-cycle");
    assert.ok(cycle && Number.parseFloat(cycle.value) <= 24, path);
    const tracks = effect.nodes.find(decl => decl.prop === "animation").value.split(",");
    assert.equal(tracks.length, 2);
    assert.ok(tracks.every(track => track.includes("var(--sleigh-cycle)") && /\binfinite\b/.test(track)), path);
    const arc = css.nodes.find(node => node.type === "atrule" && node.name === "keyframes" && node.params === "sleigh-arc");
    const opacityAt = percentage => arc.nodes.find(rule => rule.selectors.includes(percentage))?.nodes.find(decl => decl.prop === "opacity")?.value;
    assert.equal(opacityAt("0%"), "0");
    assert.equal(opacityAt("100%"), "0");
  }
});
