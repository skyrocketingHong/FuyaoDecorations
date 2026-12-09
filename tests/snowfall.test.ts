import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { makeCrystal, makeSnowfield, mountSnowfall, snowbankHeight, startSnowfall, type SnowPointerSink } from "../src/snow.ts";

void test("按视口控制雪场密度，组合细腻雪尘与三种六向冰晶", t => {
  const narrow = makeSnowfield(390);
  const desktop = makeSnowfield(1440);
  const wide = makeSnowfield(3840);
  assert.equal(narrow.length, 36);
  assert.equal(desktop.length, 90);
  assert.equal(wide.length, 108);
  assert.ok(desktop.some(item => item.kind === "dust"));
  assert.deepEqual(new Set(desktop.map(item => item.kind)), new Set(["dust", "needle", "dendrite", "plate"]));

  const random = t.mock.method(Math, "random", () => 0);
  const fineDust = makeCrystal("dust");
  const fineNeedle = makeCrystal("needle");
  random.mock.mockImplementation(() => 0.5);
  const mediumDendrite = makeCrystal("dendrite");
  random.mock.mockImplementation(() => 0.99);
  const largePlate = makeCrystal("plate");
  const largeDust = makeCrystal("dust");

  assert.equal(fineDust.arm, "");
  assert.equal(fineDust.diameter, 3.2);
  assert.equal(fineDust.sheen, undefined);
  assert.ok(largeDust.diameter > 8.0 && largeDust.diameter < 8.3);
  assert.ok(largeDust.sheen && largeDust.sheen.delay < 0 && largeDust.sheen.delay > -largeDust.sheen.duration);
  assert.equal(fineNeedle.diameter, 9.5);
  assert.equal(fineNeedle.sheen, undefined);
  assert.ok(mediumDendrite.sheen && mediumDendrite.sheen.delay < 0 && mediumDendrite.sheen.delay > -mediumDendrite.sheen.duration);
  assert.ok(largePlate.sheen && largePlate.sheen.duration > 5);
  assert.ok(fineNeedle.diameter < mediumDendrite.diameter && mediumDendrite.diameter < largePlate.diameter);
  assert.ok(largePlate.diameter > 22 && largePlate.diameter <= 23);
  assert.ok(fineDust.bounce > 14 && largePlate.bounce >= 10);
  assert.equal(new Set([fineNeedle.arm, mediumDendrite.arm, largePlate.arm]).size, 3);
});

void test("反复落雪形成自然起伏的浅蓝雪沿，同步更新描边轮廓且边角略厚", t => {
  t.mock.method(Math, "random", () => 0.5);
  const { window } = new JSDOM("", { pretendToBeVisual: true });
  const doc = window.document;
  const field = doc.createElement("div");
  Object.defineProperties(field, { clientWidth: { value: 560 }, clientHeight: { value: 400 } });
  const bank = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  const ridge = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  const crest = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  crest.setAttribute("class", "platform-snowbank-crest");
  bank.append(ridge, crest);
  field.append(bank);
  const flakes = [0, 1].map(() => {
    const flake = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    flake.setAttribute("class", "platform-snow-crystal");
    field.append(flake);
    return flake;
  });
  const motion = startSnowfall(field, ridge, [makeCrystal("dust"), makeCrystal("dendrite")])!;
  try {
    assert.equal(field.hasAttribute("data-snow-accumulated"), true);
    const initialPath = ridge.getAttribute("d")!;
    const initialPoints = Array.from(initialPath.matchAll(/Q([\d.]+) ([\d.]+)/g), ([, x, y]) => [Number(x), Number(y)]);
    const initialMiddle = Math.max(...initialPoints.filter(([x]) => x > 140 && x < 220).map(([, y]) => snowbankHeight - y));
    assert.ok(initialMiddle > 4 && initialMiddle < 9, `initialMiddle=${initialMiddle}`);
    flakes[0].style.left = "-5%";
    flakes[1].style.left = "46%";
    for (let i = 0; i < 160; i++) {
      for (const flake of flakes) flake.dispatchEvent(new window.Event("animationiteration", { bubbles: true }));
    }
    const path = ridge.getAttribute("d")!;
    const crestPath = crest.getAttribute("d")!;
    assert.match(crestPath, /^M0 [\d.]+ Q/);
    assert.equal(crestPath.includes("Z"), false);
    const points = Array.from(path.matchAll(/Q([\d.]+) ([\d.]+)/g), ([, x, y]) => [Number(x), Number(y)]);
    const middle = Math.max(...points.filter(([x]) => x > 140 && x < 220).map(([, y]) => snowbankHeight - y));
    const edge = snowbankHeight - points[0][1];
    assert.ok(middle > initialMiddle + 2 && middle < 13.5, `middle=${middle}, initial=${initialMiddle}`);
    assert.ok(edge > middle && edge < 16, `edge=${edge}, middle=${middle}`);
    // 未落雪区域保持初始薄雪沿不变
    assert.ok(points.every(([x, y], index) => x < 42 || (x > 140 && x < 220) || Math.abs(y - initialPoints[index][1]) < 0.01));
  } finally {
    motion.stop();
    window.close();
  }
});

void test("挂载雪场包含雪尘、冰晶、雪沿描边与四角冰晶霜花", () => {
  const { window } = new JSDOM("<main></main>", { pretendToBeVisual: true });
  const host = window.document.querySelector("main")!;
  const handle = mountSnowfall(host);
  try {
    assert.ok(host.querySelectorAll(".platform-snow-crystal[data-snow-dust]").length > 0);
    assert.ok(host.querySelectorAll(".platform-snow-crystal:not([data-snow-dust])").length > 0);
    assert.ok(host.querySelector(".platform-snowbank-ridge"));
    assert.ok(host.querySelector(".platform-snowbank-crest"));
    assert.equal(host.querySelectorAll(".platform-frost").length, 4);
  } finally {
    handle.destroy();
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

function parseY(transform: unknown) {
  const match = /translate3d\([^,]+,([-\d.]+)px,0\)/.exec(String(transform));
  assert.ok(match, `missing translate3d y in ${String(transform)}`);
  return Number(match[1]);
}

void test("雪花仅响应空白处的鼠标拖动，触底后先弹起再回落融入积雪", () => {
  const view = Object.assign(new Events(), {
    Element: Particle, getComputedStyle: () => ({ transform: "" }),
    DOMMatrixReadOnly: class { a = 1; b = 0; e = 50; f = 40; },
  });
  const doc = Object.assign(new Events(), { defaultView: view });
  const particle = new Particle();
  const surface = { toggleAttribute() {}, ownerDocument: doc, clientWidth: 500, clientHeight: 400, querySelectorAll: () => [particle] };
  let bank = "";
  const ridge = { setAttribute(_: string, value: string) { bank = value; } };
  const stop = startSnowfall(surface as unknown as HTMLDivElement, ridge as unknown as SVGPathElement, [makeCrystal("dendrite")])!.stop;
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
    assert.match(String(particle.animations[1].frames[0].transform), /translate3d\(220\.00px,100\.00px,0\)/);
    particle.animations[1].onfinish!();
    assert.match(bank, /^M0 28 V/);
    const ridgePoints = Array.from(bank.matchAll(/Q([\d.]+) ([\d.]+)/g), ([, x, y]) => [Number(x), Number(y)]);
    assert.ok(ridgePoints.some(([x, y]) => x > 110 && x < 220 && y < snowbankHeight));
    const settle = particle.animations[2];
    assert.equal(settle.frames[0].transform, particle.animations[1].frames.at(-1)?.transform);
    assert.equal(settle.frames[0].opacity, 1);
    assert.equal(settle.frames.at(-1)?.opacity, 0);
    // 验证触底后先向上弹起（Y 减小），再回落到雪沿并最终沉入消散
    const touchdownY = parseY(settle.frames[0].transform);
    const bounceYs = settle.frames.map(frame => parseY(frame.transform));
    const apexY = Math.min(...bounceYs);
    const apexIndex = bounceYs.indexOf(apexY);
    assert.ok(apexY < touchdownY - 8, `expected upward bounce: apex=${apexY}, touchdown=${touchdownY}`);
    assert.ok(apexIndex > 0 && apexIndex < bounceYs.length - 2);
    assert.ok(bounceYs[bounceYs.length - 1] > apexY + 8, "expected fall back down after bounce apex");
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
  const motion = startSnowfall(surface as unknown as HTMLDivElement, { setAttribute() {} } as unknown as SVGPathElement, [makeCrystal("plate")], sink)!;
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
