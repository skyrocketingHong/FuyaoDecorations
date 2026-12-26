import assert from "node:assert/strict";
import test from "node:test";
import { startFireworks } from "../src/fireworks.ts";

void test("烟花升空后绽放并在余烬消散后停歇，后台暂停保持相位", () => {
  let resize: (entries: { contentRect: { width: number; height: number } }[]) => void = () => {};
  let next: FrameRequestCallback | undefined;
  let time = 0;
  let strokes = 0, halos = 0, glowTiles = 0;
  let coolingStage = 0;
  let clears = 0;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  function include(x: number, y: number, radius: number) {
    left = Math.min(left, x - radius);
    top = Math.min(top, y - radius);
    right = Math.max(right, x + radius);
    bottom = Math.max(bottom, y + radius);
  }
  const paletteRows = new Set<number>();
  const ctx = {
    lineWidth: 0,
    clearRect(x: number, y: number, w: number, h: number) {
      assert.ok(strokes > 0, "a blank interval requires no canvas clear");
      assert.ok(x <= left && y <= top && x + w >= right && y + h >= bottom, "clear every stroke, tail and glow");
      assert.ok(w * h < 420 * 240 / 2, "clear only the previous burst area");
      left = top = Infinity;
      right = bottom = -Infinity;
      strokes = 0; halos = 0;
      clears++;
    },
    drawImage(_image: unknown, sx: number, sy: number, tile: number, _height: number, x: number, y: number, w: number, h: number) {
      include(x + w / 2, y + h / 2, w / 2);
      halos++; coolingStage = Math.max(coolingStage, sx / tile); paletteRows.add(sy / tile);
    },
    setTransform() {}, beginPath() {},
    moveTo(x: number, y: number) { include(x, y, this.lineWidth / 2); },
    lineTo(x: number, y: number) { include(x, y, this.lineWidth / 2); },
    stroke() { strokes++; },
  };
  let reduceMotion: () => void = () => {};
  const media = {
    matches: false,
    addEventListener(_: string, call: () => void) { reduceMotion = call; },
    removeEventListener() {},
  };
  const events = new EventTarget();
  const view = {
    matchMedia: () => media,
    requestAnimationFrame: (callback: FrameRequestCallback) => { next = callback; return 1; },
    cancelAnimationFrame: () => { next = undefined; },
    ResizeObserver: class {
      constructor(call: typeof resize) { resize = call; }
      observe() {}
      disconnect() {}
    },
    MutationObserver: class { observe() {} disconnect() {} },
  };
  const doc = Object.assign(events, { defaultView: view, documentElement: { dataset: {} }, hidden: false,
    createElement() { return { getContext() { return {
      createRadialGradient: () => ({ addColorStop() {} }), fillRect() { glowTiles++; },
    }; } }; },
  });
  const canvas = { ownerDocument: doc, dataset: {} as Record<string, string>, getContext: () => ctx };
  const motion = startFireworks(canvas as unknown as HTMLCanvasElement);
  assert.ok(motion);
  function advance(frames: number) {
    for (let i = 0; i < frames; i++) {
      assert.ok(next);
      next(time += 40);
      assert.ok(strokes + halos <= 48 * 3 + 2, "one active shell and no more than three draws per spark plus its core");
    }
  }

  try {
    resize([{ contentRect: { width: 420, height: 240 } }]);
    assert.ok("fireworksReady" in canvas.dataset);
    advance(10);
    assert.equal(strokes, 5);
    advance(22);
    assert.ok(strokes > 40 && halos > 0);
    doc.hidden = true;
    doc.dispatchEvent(new Event("visibilitychange"));
    assert.equal(next, undefined);
    doc.hidden = false;
    doc.dispatchEvent(new Event("visibilitychange"));
    time += 60_000;
    advance(1);
    assert.ok(strokes > 40, "resume the same burst");
    advance(52);
    assert.equal(strokes, 0, "embers have faded before the next launch");
    const blank = clears;
    advance(4);
    assert.equal(clears, blank);
    assert.ok(coolingStage > 2, "particles reach the cooler ember colors");
    advance(176);
    assert.deepEqual([...paletteRows].sort(), [0, 1, 2]);
    assert.equal(glowTiles, 18, "the three six-stage glow ramps are painted only once");
    media.matches = true;
    reduceMotion();
    assert.equal(next, undefined);
  } finally {
    motion.stop();
  }
  assert.equal(next, undefined);
  assert.ok(!("fireworksReady" in canvas.dataset));
});
