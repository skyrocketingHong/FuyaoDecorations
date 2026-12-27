import assert from "node:assert/strict";
import { access, cp, mkdtemp, readFile, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { JSDOM } from "jsdom";
import { buildBrowser } from "../tools/build-browser.mjs";
import { browserContract, framePlates, validateRelease } from "../tools/browser-release.mjs";
import { effectDirectory } from "../tools/pack-layout.mjs";
import { publishBrowser } from "../tools/publish-browser.mjs";

test("an effect without an illustration ships the perimeter plates it has, and nothing else", () => {
  const entries = ["snowfall.css", "snowfall-top.png", "snowfall-bottom.png", "snowfall-left.png", "snowfall.svg"];
  assert.deepEqual(framePlates("snowfall", entries), ["snowfall-top.png", "snowfall-left.png", "snowfall-bottom.png"]);
  assert.deepEqual(framePlates("memorial-day", entries), []);
  assert.deepEqual(framePlates("snowfall", []), []);
  // The plates resolve by base name wherever the effect keeps its files.
  const nested = ["season/winter/snowfall.css", "season/winter/snowfall-bottom.png", "season/winter/snowfall-top.png",
    "season/winter/snowfall-left.png", "season/summer/summer-pond-top.png", "season/autumn/snowfall-plaque.png"];
  assert.deepEqual(framePlates("snowfall", nested), ["season/winter/snowfall-top.png", "season/winter/snowfall-left.png", "season/winter/snowfall-bottom.png"]);
  assert.deepEqual(framePlates("summer-pond", nested), ["season/summer/summer-pond-top.png"]);
});

test("browser releases are self-contained, activate atomically and keep older asset URLs valid", async t => {
  const work = await mkdtemp(join(tmpdir(), "fuyao-decoration-release-"));
  t.after(() => rm(work, { recursive: true, force: true }));
  const first = join(work, "first");
  const next = join(work, "next");
  const incomplete = join(work, "incomplete");
  const site = join(work, "served");
  const current = async () => JSON.parse(await readFile(join(site, "current.json"), "utf8"));

  await buildBrowser(first, { version: "27.0.1", buildTrain: "1A", build: 1 });
  await buildBrowser(next, { version: "27.0.2", buildTrain: "1A", build: 2 });
  const manifest = join(first, "release.json");
  const metadata = JSON.parse(await readFile(manifest, "utf8"));
  assert.equal(metadata.buildNumber, "1A1");
  assert.equal(metadata.channel, "release");
  for (const buildNumber of ["1B1", "1A01", "1A1\n", undefined]) {
    await writeFile(manifest, JSON.stringify({ ...metadata, buildNumber }));
    await assert.rejects(validateRelease(first), /build metadata/);
  }
  // Existing releases have neither field and must remain usable for rollback.
  delete metadata.buildNumber;
  delete metadata.channel;
  await writeFile(manifest, JSON.stringify(metadata));
  await cp(next, incomplete, { recursive: true });
  await unlink(join(incomplete, `packs/decoration.seasonal/assets/${effectDirectory("winter-village")}/winter-village.png`));
  assert.equal(await publishBrowser(site, first), "27.0.1");
  await assert.rejects(publishBrowser(site, incomplete), /Incomplete or changed/);
  assert.deepEqual(await current(), { contract: browserContract, version: "27.0.1" });

  const runtime = version => import(pathToFileURL(join(site, "versions", version, "index.js")).href);
  const initial = await runtime("27.0.1");
  const page = new JSDOM("<main></main>", { pretendToBeVisual: true });
  t.after(() => page.window.close());
  const decoration = initial.mountDecoration(page.window.document.body, "winter-village", { reducedMotion: true });
  t.after(() => decoration.destroy());
  // Every file of an effect is served from the directory of that effect, as in the pack.
  const released = (id, file) => new RegExp(`/versions/27\\.0\\.1/packs/decoration\\.seasonal/assets/${effectDirectory(id)}/${file}$`);
  const asset = new URL(page.window.document.querySelector(".decoration-illustration").src);
  assert.match(asset.pathname, released("winter-village", "winter-village\\.png"));
  const baseAsset = new URL(page.window.document.querySelector(".holiday-base").src);
  const detailAsset = new URL(page.window.document.querySelector(".holiday-detail").src);
  assert.match(baseAsset.pathname, released("winter-village", "winter-village-base\\.png"));
  assert.match(detailAsset.pathname, released("winter-village", "winter-village-detail\\.png"));
  const pond = initial.mountDecoration(page.window.document.body, "summer-pond", { reducedMotion: false });
  t.after(() => pond.destroy());
  const pondUrls = new Set([...page.window.document.querySelectorAll('[data-fuyao-effect="summer-pond"] img')].map(img => img.src));
  for (const suffix of ["", "-base", "-ripples", "-koi", "-leaves", "-flowers", "-splash", "-frog", "-frog-air", "-dragonfly", "-wings"]) {
    const match = [...pondUrls].find(src => released("summer-pond", `summer-pond${suffix}\\.png`).test(new URL(src).pathname));
    assert.ok(match, `missing summer-pond${suffix}.png in browser release`);
    await access(fileURLToPath(new URL(match)));
  }
  // Perimeter plates travel with their effect, and the runtime mounts them from the release.
  // Side strips come first; each horizontal plate hangs twice, from the left edge and from the right.
  const plates = { "spring-blossoms": "left,right,bottom-left,bottom-right,top-left,top-right", "summer-pond": "left,right,top-left,top-right" };
  for (const [effect, plateList] of Object.entries(plates)) {
    const handle = initial.mountDecoration(page.window.document.body, effect, { reducedMotion: false });
    t.after(() => handle.destroy());
    const frame = page.window.document.querySelector(`.fuyao-perimeter-frame[data-frame-effect="${effect}"]`);
    assert.ok(frame, effect);
    assert.equal(frame.dataset.frameTier, "season");
    const sides = plateList.split(",");
    assert.deepEqual([...frame.children].map(img => img.className), sides.map(side => `perimeter-${side}`));
    for (const img of frame.children) {
      const asset = new URL(img.src);
      assert.match(asset.pathname, released(effect, `${effect}-(?:left|right|bottom|top)\\.png`));
      await access(fileURLToPath(asset));
    }
    // Both halves of a horizontal plate point at the one picture of that edge.
    for (const edge of ["top", "bottom"]) {
      const halves = [...frame.children].filter(img => img.classList.contains(`perimeter-${edge}-left`) || img.classList.contains(`perimeter-${edge}-right`));
      assert.ok(halves.length === 0 || halves.length === 2, `${effect} ${edge}`);
      assert.equal(new Set(halves.map(img => img.src)).size, halves.length ? 1 : 0);
    }
  }
  assert.ok(initial.decorationPacks.length > 0 && typeof initial.selectDecorationRules === "function");
  assert.equal(typeof initial.mountDecorationCalendar, "function");
  assert.equal(typeof initial.supportsReducedMotion, "function");
  assert.equal(typeof initial.selectDisplayEffects, "function");
  assert.equal(typeof initial.normalizeManualDecorationItems, "function");
  assert.equal(typeof initial.mountDecorationStage, "function");

  const manualHost = page.window.document.createElement("div");
  page.window.document.body.append(manualHost);
  const manualIds = initial.selectDisplayEffects({
    scheduleEnabled: false, manualEnabled: true,
    manualItems: initial.normalizeManualDecorationItems([{ id: "m1", effect: "winter-village" }]),
  }, new Set(["winter-village"]));
  assert.deepEqual(manualIds, ["winter-village"]);
  const manualStage = initial.mountDecorationStage(manualHost, { effects: manualIds, reducedMotion: true });
  try {
    const manualImg = manualHost.querySelector(".decoration-illustration");
    assert.match(new URL(manualImg.src).pathname, released("winter-village", "winter-village\\.png"));
    await access(fileURLToPath(new URL(manualImg.src)));
  } finally {
    manualStage.destroy();
    manualHost.remove();
  }

  assert.equal(await publishBrowser(site, next), "27.0.2");
  assert.equal((await current()).version, "27.0.2");
  assert.notEqual(await runtime("27.0.2"), initial);
  await access(fileURLToPath(asset));
  const css = await readFile(join(site, "versions/27.0.2/style.css"), "utf8");
  assert.match(css, /\.fuyao-decoration/);
  assert.match(css, /\.fuyao-calendar/);
  assert.match(css, /\.fuyao-perimeter-stage/);
  await assert.rejects(publishBrowser(site, "27.0.9", true), { code: "ENOENT" });
  assert.equal((await current()).version, "27.0.2");

  assert.equal(await publishBrowser(site, "27.0.1", true), "27.0.1");
  assert.equal((await current()).version, "27.0.1");
  assert.equal(await publishBrowser(site, first), "27.0.1");
});
