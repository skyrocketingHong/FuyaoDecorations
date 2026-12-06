import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { decorationPacks } from "../dist/catalog.js";

test("standalone npm tarball includes the full signed-pack source layout and calendar exports", () => {
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  const [packed] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--ignore-scripts", "--json"], { cwd, encoding: "utf8" }));
  const files = new Set(packed.files.map(file => file.path));
  for (const { id, effects } of decorationPacks) {
    const location = `packs/${id}/assets/`;
    assert.ok(files.has(location + "decorations.json"));
    for (const effect of effects) {
      assert.ok(files.has(location + effect.id + ".css"));
      if (effect.illustration) assert.ok(files.has(location + effect.id + ".svg"));
    }
  }
  for (const file of ["calendar-widget.js", "calendar-widget.d.ts", "calendar-widget.css", "style.css"]) {
    assert.ok(files.has("dist/" + file));
  }
});
