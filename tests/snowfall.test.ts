import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { makeCrystal, makeSnowfield, snowbankHeight, startSnowfall, type SnowPointerSink } from "../src/snow.ts";

void test("按视口控制雪花密度，三种六向枝形可以独立匹配大小", t => {
  assert.equal(makeSnowfield(390).length, 24);
  assert.equal(makeSnowfield(1440).length, 60);
  assert.equal(makeSnowfield(3840).length, 80);
  const random = t.mock.method(Math, "random", () => 0);
  const fine = makeCrystal();
  random.mock.mockImplementation(() => 0.5);
  const medium = makeCrystal();
  random.mock.mockImplementation(() => 0.99);
  const large = makeCrystal();
  assert.equal(fine.diameter, 7);
  assert.equal(fine.sheen, undefined);
  assert.ok(medium.sheen && medium.sheen.delay < 0 && medium.sheen.delay > -medium.sheen.duration);
  assert.ok(large.sheen && large.sheen.duration > 7);
  assert.ok(fine.diameter < medium.diameter && medium.diameter < large.diameter);
  assert.ok(large.diameter > 39 && large.diameter < 40);
  assert.equal(new Set([fine.arm, medium.arm, large.arm]).size, 3);
});

void test("反复落雪仍维持薄雪沿，边角比中段略厚", t => {
  t.mock.method(Math, "random", () => 0.5);
  const { window } = new JSDOM("", { pretendToBeVisual: true });
  const doc = window.document;
  const field = doc.createElement("div");
  Object.defineProperties(field, { clientWidth: { value: 560 }, clientHeight: { value: 400 } });
  const ridge = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  const flakes = [0, 1].map(() => {
    const flake = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    flake.setAttribute("class", "platform-snow-crystal");
    field.append(flake);
    return flake;
  });
  const motion = startSnowfall(field, ridge, flakes.map(makeCrystal))!;
  try {
    flakes[0].style.left = "-5%";
    flakes[1].style.left = "46%";
    for (let i = 0; i < 160; i++) {
      for (const flake of flakes) flake.dispatchEvent(new window.Event("animationiteration", { bubbles: true }));
    }
    const path = ridge.getAttribute("d")!;
    const points = Array.from(path.matchAll(/Q([\d.]+) ([\d.]+)/g), ([, x, y]) => [Number(x), Number(y)]);
    const middle = Math.max(...points.filter(([x]) => x > 150 && x < 210).map(([, y]) => snowbankHeight - y));
    const edge = snowbankHeight - points[0][1];
    assert.ok(middle > 2 && middle < 5);
    assert.ok(edge > middle && edge < 9);
    assert.ok(points.every(([x, y]) => x < 30 || (x > 150 && x < 210) || y === snowbankHeight));
  } finally {
    motion.stop();
    window.close();
  }
});

class Events {
  listeners = new Map<string, (event: object) => void>();
  addEventListener(type: string, listener: (event: object) => void) { this.listeners.set(type, listener); }
  removeEventListener(type: string) { this.listeners.delete(type); }
  emit(type: string, event: object) { this.listeners.get(type)?.(event); }
}

class Particle {
  control = false;
  style = { transform: "", removeProperty: () => { this.style.transform = ""; } };
  animations: { frames: Keyframe[]; cancelled: boolean; onfinish: (() => void) | null; cancel(): void }[] = [];
  animate(frames: Keyframe[]) {
    const animation = { frames, cancelled: false, onfinish: null, cancel() { this.cancelled = true; } };
    this.animations.push(animation);
    return animation;
  }
  closest() { return this.control ? this : null; }
  getBoundingClientRect() { return { left: 50, top: 40, right: 68, bottom: 58 }; }
}

void test("雪花仅响应空白处的鼠标拖动，从松手位置继续下落，触底形成积雪", () => {
  const view = Object.assign(new Events(), {
    Element: Particle, getComputedStyle: () => ({ transform: "" }),
    DOMMatrixReadOnly: class { a = 1; b = 0; e = 50; f = 40; },
  });
  const doc = Object.assign(new Events(), { defaultView: view });
  const particle = new Particle();
  const surface = { toggleAttribute() {}, ownerDocument: doc, clientWidth: 500, clientHeight: 400, querySelectorAll: () => [particle] };
  let bank = "";
  const ridge = { setAttribute(_: string, value: string) { bank = value; } };
  const stop = startSnowfall(surface as unknown as HTMLDivElement, ridge as unknown as SVGPathElement, [makeCrystal()])!.stop;
  const pointer = { isPrimary: true, button: 0, buttons: 1, pointerType: "mouse", pointerId: 3, clientX: 52, clientY: 44, target: particle };
  try {
    particle.control = true;
    doc.emit("pointerdown", pointer);
    particle.control = false;
    doc.emit("pointerdown", { ...pointer, pointerType: "touch" });
    assert.equal(particle.animations[0].cancelled, false);
    doc.emit("pointerdown", pointer);
    assert.equal(particle.animations[0].cancelled, true);
    doc.emit("pointermove", { ...pointer, clientX: 222, clientY: 104 });
    assert.match(particle.style.transform, /translate3d\(220px,100px,0\)/);
    doc.emit("pointerup", pointer);
    assert.match(String(particle.animations[1].frames[0].transform), /translate3d\(220px,100px,0\)/);
    particle.animations[1].onfinish!();
    assert.match(bank, /^M0 28 V/);
    const ridgePoints = Array.from(bank.matchAll(/Q([\d.]+) ([\d.]+)/g), ([, x, y]) => [Number(x), Number(y)]);
    assert.ok(ridgePoints.some(([x, y]) => x > 135 && x < 200 && y < snowbankHeight));
    const settle = particle.animations[2];
    assert.equal(settle.frames[0].transform, particle.animations[1].frames.at(-1)?.transform);
    assert.equal(settle.frames[0].opacity, 1);
    assert.equal(settle.frames.at(-1)?.opacity, 0);
    doc.emit("pointerdown", pointer);
    assert.equal(settle.cancelled, false);
    settle.onfinish!();
    assert.equal(particle.animations.length, 4);
  } finally { stop(); }
  assert.equal(particle.animations[2].cancelled, true);
  assert.equal(particle.animations[3].cancelled, true);
  assert.equal(particle.animations[3].onfinish, null);
  assert.equal(doc.listeners.size + view.listeners.size, 0);
});

void test("宿主自行过滤指针时不再监听文档，拖动、松手和取消与文档模式一致", () => {
  const view = Object.assign(new Events(), {
    Element: Particle, getComputedStyle: () => ({ transform: "" }),
    DOMMatrixReadOnly: class { a = 1; b = 0; e = 50; f = 40; },
  });
  const doc = Object.assign(new Events(), { defaultView: view });
  const particle = new Particle();
  const surface = { toggleAttribute() {}, ownerDocument: doc, clientWidth: 500, clientHeight: 400, querySelectorAll: () => [particle] };
  const sink: SnowPointerSink = {};
  const motion = startSnowfall(surface as unknown as HTMLDivElement, { setAttribute() {} } as unknown as SVGPathElement, [makeCrystal()], sink)!;
  try {
    assert.deepEqual([...doc.listeners.keys()], ["visibilitychange"]);
    sink.press!({ clientX: 52, clientY: 44, pointerId: 3 });
    assert.equal(particle.animations[0].cancelled, true);
    sink.drag!({ clientX: 222, clientY: 104, pointerId: 3, buttons: 1 });
    assert.match(particle.style.transform, /translate3d\(220px,100px,0\)/);
    // 另一个指针的移动与松手不改变当前拖动
    sink.drag!({ clientX: 10, clientY: 10, pointerId: 4, buttons: 1 });
    sink.release!(4);
    assert.match(particle.style.transform, /translate3d\(220px,100px,0\)/);
    sink.cancel!();
    assert.equal(particle.animations.length, 2);
    // 主键松开即结束拖动
    sink.press!({ clientX: 52, clientY: 44, pointerId: 3 });
    assert.equal(particle.animations[1].cancelled, true);
    sink.drag!({ clientX: 60, clientY: 60, pointerId: 3, buttons: 0 });
    assert.equal(particle.animations.length, 3);
    sink.press!({ clientX: 52, clientY: 44, pointerId: 5 });
    sink.release!(5);
    assert.equal(particle.animations.length, 4);
  } finally { motion.stop(); }
  assert.equal(sink.press, undefined);
  assert.equal(sink.drag, undefined);
  assert.equal(sink.release, undefined);
  assert.equal(sink.cancel, undefined);
  assert.equal(doc.listeners.size + view.listeners.size, 0);
});
