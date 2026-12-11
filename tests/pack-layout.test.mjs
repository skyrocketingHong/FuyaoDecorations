import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { decorationPacks, frameTier } from "../dist/catalog.js";
import { artworkFrameLayers } from "../dist/pack-data.js";
import { effectDirectory, effectFiles, frameSides, isEffectFile, listPackAssets, readPackAssets } from "../tools/pack-layout.mjs";

const assets = new URL("../packs/decoration.seasonal/assets/", import.meta.url);
const entries = await listPackAssets(assets);
const effects = decorationPacks[0].effects;
const files = readPackAssets(effects, entries);

test("素材按层级、节气、节日和季节分目录：每个效果的全部文件在同一个目录，根目录只留效果目录", () => {
  assert.deepEqual(readdirSync(assets).sort(), ["decorations.json", "festival", "season", "solar"]);
  // The catalog stays at the root of assets; every other file below the directory of its effect.
  assert.equal(entries.length, [...files.values()].reduce((total, list) => total + list.size, 0) + 1);
  assert.equal(entries[0], "decorations.json");
  for (const { id } of effects) {
    const directory = `${effectDirectory(id)}/`;
    // One stylesheet per effect, and every file of it below its own directory, three levels deep.
    assert.ok(files.get(id).has(`${id}.css`), `${id}.css`);
    for (const [name, entry] of files.get(id)) {
      assert.equal(entry, directory + name, `${id}: ${name} sits outside ${directory}`);
    }
  }
  // Resolving by base name finds the file of each effect whatever directory it sits in.
  for (const { id } of effects) assert.deepEqual(effectFiles(id, entries), [...files.get(id).values()]);
  assert.deepEqual(isEffectFile("summer-pond", "summer-pond-koi.png"), true);
  assert.deepEqual(isEffectFile("summer-pond", "summer-pondish.png"), false);
});

test("目录归属：季节下是春夏秋冬，节气下是二十四个节气，节日下是各节日效果", () => {
  assert.equal(effectDirectory("spring-blossoms"), "season/spring");
  assert.equal(effectDirectory("summer-pond"), "season/summer");
  assert.equal(effectDirectory("autumn-leaves"), "season/autumn");
  assert.equal(effectDirectory("snowfall"), "season/winter");
  assert.equal(effectDirectory("solar-dongzhi"), "solar/dongzhi");
  assert.equal(effectDirectory("lantern-court"), "festival/lantern-court");
  assert.equal(effectDirectory("memorial-day"), "festival/memorial-day");
  const byTier = { season: new Set(), solar: new Set(), festival: new Set() };
  for (const { id } of effects) byTier[frameTier(id)].add(effectDirectory(id));
  assert.deepEqual([...byTier.season].sort(), ["season/autumn", "season/spring", "season/summer", "season/winter"]);
  assert.equal(byTier.solar.size, 24);
  assert.deepEqual([...byTier.solar].sort(), effects.filter(({ id }) => id.startsWith("solar-"))
    .map(({ id }) => `solar/${id.slice("solar-".length)}`).sort());
  assert.equal(byTier.festival.size, 12);
  // Every directory of the pack is the directory of an effect, and each holds at least one file.
  const directories = new Set(entries.filter(entry => entry !== "decorations.json").map(entry => join(entry, "..")));
  assert.deepEqual([...directories].sort(), [...new Set(effects.map(({ id }) => effectDirectory(id)))].sort());
  assert.deepEqual(readdirSync(new URL("season/", assets)).sort(), ["autumn", "spring", "summer", "winter"]);
  assert.equal(readdirSync(new URL("solar/", assets)).length, 24);
  assert.equal(readdirSync(new URL("festival/", assets)).length, 12);
});

test("目录读取拒绝重复的文件名、放错目录的文件和不属于任何效果的文件", () => {
  const sample = [{ id: "snowfall" }, { id: "solar-dongzhi" }];
  const pack = ["decorations.json", "season/winter/snowfall.css", "season/winter/snowfall-top.png", "solar/dongzhi/solar-dongzhi.css"];
  assert.deepEqual([...readPackAssets(sample, pack).get("snowfall").keys()], ["snowfall.css", "snowfall-top.png"]);
  assert.throws(() => readPackAssets(sample, ["season/winter/snowfall.css", "season/spring/snowfall.css"]),
    /Duplicate pack asset: snowfall\.css/);
  assert.throws(() => readPackAssets(sample, ["season/winter/snowfall.css", "solar/dongzhi/snowfall-top.png"]),
    /Asset of snowfall outside season\/winter\/: solar\/dongzhi\/snowfall-top\.png/);
  assert.throws(() => readPackAssets(sample, ["season/winter/snowfall.css", "festival/kite/kite.png"]),
    /Pack asset belongs to no effect: festival\/kite\/kite\.png/);
});

test("12 个效果带周界边饰，共 47 张透明 PNG，每张小于 256 KiB，荷塘的底边沿用岸景", () => {
  const fourSides = ["top", "left", "right", "bottom"];
  const framed = {
    "spring-blossoms": fourSides, "summer-pond": ["top", "left", "right"],
    "snowfall": fourSides, "autumn-leaves": fourSides,
    "winter-village": fourSides, "solar-dongzhi": fourSides, "solar-xiaohan": fourSides, "solar-dahan": fourSides,
    "solar-lichun": fourSides, "lantern-court": fourSides, "solar-yushui": fourSides, "solar-jingzhe": fourSides,
  };
  const shipped = Object.fromEntries(effects.flatMap(({ id }) => artworkFrameLayers(id) ? [[id, Object.keys(artworkFrameLayers(id))]] : []));
  assert.deepEqual(shipped, framed);
  let plates = 0;
  for (const { id } of effects) {
    // The four side names are reserved keys: a plate never counts as an illustration or scene layer.
    assert.deepEqual(frameSides.filter(side => files.get(id).has(`${id}-${side}.png`)), artworkFrameLayers(id) ? Object.keys(artworkFrameLayers(id)) : [], id);
    for (const side of frameSides) {
      const entry = files.get(id).get(`${id}-${side}.png`);
      if (!entry) continue;
      const bytes = readFileSync(new URL(entry, assets));
      assert.ok(bytes.length < 256 * 1024, `${entry} is ${bytes.length} bytes`);
      assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], entry);
      plates++;
    }
  }
  assert.equal(plates, 47);
  // The frame tier of an effect is the top directory of its files.
  for (const { id } of effects) assert.equal(effectDirectory(id).split("/")[0], frameTier(id), id);
});
