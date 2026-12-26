import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { makeCrystal, makeSnowfield, mountSnowfall, snowbankHeight, snowfieldScale, startSnowfall, type SnowPointerSink } from "../src/snow.ts";

void test("按视口控制雪场密度，组合细腻雪尘与三种六向冰晶，并按画面尺寸缩放", t => {
  const narrow = makeSnowfield(390);
  const desktop = makeSnowfield(1440);
  const wide = makeSnowfield(3840);
  assert.equal(narrow.length, 36);
  assert.equal(desktop.length, 90);
  assert.equal(wide.length, 108);
  assert.deepEqual(new Set(desktop.map(item => item.kind)), new Set(["dust", "needle", "dendrite", "plate"]));

  assert.equal(snowfieldScale(1280, 720), 1);
  assert.ok(snowfieldScale(390, 844) < 1);
  assert.ok(snowfieldScale(1920, 1080) > 1.35 && snowfieldScale(1920, 1080) < 1.6);
  assert.ok(snowfieldScale(3840, 2160) > snowfieldScale(1920, 1080));

  const random = t.mock.method(Math, "random", () => 0);
  const fineDust = makeCrystal("dust");
  const fineNeedle = makeCrystal("needle");
  random.mock.mockImplementation(() => 0.5);
  const mediumDendrite = makeCrystal("dendrite");
  random.mock.mockImplementation(() => 0.99);
  const largePlate = makeCrystal("plate");
  const largeDust = makeCrystal("dust");

  assert.equal(fineDust.arm, "");
  assert.equal(fineDust.diameter, 4.2);
  assert.equal(fineDust.sheen, undefined);
  assert.ok(largeDust.diameter > 9.1 && largeDust.diameter < 9.5);
  assert.ok(largeDust.sheen && largeDust.sheen.delay < 0 && largeDust.sheen.delay > -largeDust.sheen.duration);
  assert.equal(fineNeedle.diameter, 11.5);
  assert.equal(fineNeedle.sheen, undefined);
  assert.ok(mediumDendrite.sheen && mediumDendrite.sheen.delay < 0 && mediumDendrite.sheen.delay > -mediumDendrite.sheen.duration);
  assert.ok(largePlate.sheen && largePlate.sheen.duration > 5);
  assert.ok(fineNeedle.diameter < mediumDendrite.diameter && mediumDendrite.diameter < largePlate.diameter);
  assert.ok(largePlate.diameter > 24 && largePlate.diameter <= 24.5);
  assert.ok(fineDust.bounce >= 4 && fineDust.bounce <= 12);
  assert.ok(largePlate.bounce >= 4 && largePlate.bounce <= 11);
  assert.equal(new Set([fineNeedle.arm, mediumDendrite.arm, largePlate.arm]).size, 3);
});

void test("反复落雪形成多频自然起伏雪沿，同步更新描边轮廓且边角略厚", t => {
  t.mock.method(Math, "random", () => 0.5);
  const { window } = new JSDOM("", { pretendToBeVisual: true });
  let pending: FrameRequestCallback | undefined;
  window.requestAnimationFrame = callback => {
    assert.equal(pending, undefined);
    pending = callback;
    return 1;
  };
  window.cancelAnimationFrame = () => { pending = undefined; };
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
    // CSS 回退把最后 6% 留给触底和消散，前 94% 仍与主动画等速。
    for (const flake of flakes) {
      assert.ok(Math.abs(parseFloat(flake.style.animationDuration) * .94 - 12) < 1e-6);
      assert.equal(flake.style.animationDelay, "4s");
    }
    assert.equal(field.hasAttribute("data-snow-accumulated"), true);
    const initialPath = ridge.getAttribute("d")!;
    const initialPoints = Array.from(initialPath.matchAll(/Q([\d.]+) ([\d.]+)/g), ([, x, y]) => [Number(x), Number(y)]);
    const initialMiddle = Math.max(...initialPoints.filter(([x]) => x > 140 && x < 220).map(([, y]) => snowbankHeight - y));
    const initialEdge = snowbankHeight - initialPoints[0][1];
    assert.ok(initialMiddle > 4 && initialMiddle < 11, `initialMiddle=${initialMiddle}`);
    flakes[0].style.left = "-5%";
    flakes[1].style.left = "46%";
    for (let i = 0; i < 160; i++) {
      for (const flake of flakes) flake.dispatchEvent(new window.Event("animationiteration", { bubbles: true }));
    }
    assert.equal(ridge.getAttribute("d"), initialPath);
    assert.ok(pending);
    pending(1);
    pending = undefined;
    const path = ridge.getAttribute("d")!;
    const crestPath = crest.getAttribute("d")!;
    assert.match(crestPath, /^M0 [\d.]+ Q/);
    assert.equal(path, `M0 28 V${crestPath.slice(3)} V28 Z`);
    assert.equal(crestPath.includes("Z"), false);
    const points = Array.from(path.matchAll(/Q([\d.]+) ([\d.]+)/g), ([, x, y]) => [Number(x), Number(y)]);
    const middle = Math.max(...points.filter(([x]) => x > 140 && x < 220).map(([, y]) => snowbankHeight - y));
    const edge = snowbankHeight - points[0][1];
    assert.ok(middle > initialMiddle + 1.2 && middle < 16, `middle=${middle}, initial=${initialMiddle}`);
    assert.ok(edge > initialEdge + 1.2 && edge < 16.5, `edge=${edge}, initialEdge=${initialEdge}`);
    // 未落雪区域保持初始薄雪沿不变
    assert.ok(points.every(([x, y], index) => x < 42 || (x > 140 && x < 220) || Math.abs(y - initialPoints[index][1]) < 0.01));
    flakes[0].style.left = "98%";
    flakes[0].dispatchEvent(new window.Event("animationiteration", { bubbles: true }));
    assert.ok(pending);
  } finally {
    motion.stop();
    assert.equal(pending, undefined);
    window.close();
  }
});

void test("挂载雪场包含独立雪花容器、雪尘、冰晶、雪沿描边与四角结晶霜花", () => {
  const { window } = new JSDOM("<main></main>", { pretendToBeVisual: true });
  const host = window.document.querySelector("main")!;
  const handle = mountSnowfall(host);
  try {
    assert.ok(host.querySelector(".platform-snow-flakes"));
    assert.ok(host.querySelectorAll(".platform-snow-crystal[data-snow-dust]").length > 0);
    assert.ok(host.querySelectorAll(".platform-snow-crystal:not([data-snow-dust])").length > 0);
    assert.ok(host.querySelector(".platform-snowbank-ridge"));
    assert.ok(host.querySelector(".platform-snowbank-crest"));
    assert.equal(host.querySelectorAll(".platform-frost").length, 4);
    assert.equal(host.querySelectorAll(".platform-frost .frost-rime-crisp").length, 4);
  } finally {
    handle.destroy();
    window.close();
  }
});

void test("带周界边饰的落雪只在未被边饰替代的两侧保留角部霜花，保留的霜花形状不变", () => {
  const frosts = (edges?: readonly ("top" | "bottom")[]) => {
    const { window } = new JSDOM("<main></main>", { pretendToBeVisual: true });
    const host = window.document.querySelector("main")!;
    const handle = mountSnowfall(host, undefined, edges);
    const result = [...host.querySelectorAll(".platform-frost")].map(node => ({
      corner: [...node.classList].find(name => name.startsWith("platform-frost-"))!.replace("platform-frost-", ""),
      fine: node.querySelector(".frost-needles-fine")!.getAttribute("d"),
      bold: node.querySelector(".frost-needles-bold")!.getAttribute("d"),
    }));
    handle.destroy();
    window.close();
    return result;
  };
  const every = frosts();
  assert.deepEqual(every.map(({ corner }) => corner), ["top-right", "bottom-left", "bottom-right", "top-left"]);
  const topPlated = frosts(["top"]);
  assert.deepEqual(topPlated, every.filter(({ corner }) => corner.startsWith("bottom")));
  assert.deepEqual(frosts(["bottom"]), every.filter(({ corner }) => corner.startsWith("top")));
  assert.deepEqual(frosts(["top", "bottom"]), []);
});

class Events {
  listeners = new Map<string, (event: object) => void>();
  addEventListener(type: string, listener: (event: object) => void) { this.listeners.set(type, listener); }
  removeEventListener(type: string) { this.listeners.delete(type); }
  emit(type: string, event: object) { this.listeners.get(type)?.(event); }
}

class Particle {
  control = false;
  attrs = new Map<string, string>();
  style = { transform: "", removeProperty: () => { this.style.transform = ""; } };
  animations: { frames: Keyframe[]; duration: number; delay: number; cancelled: boolean; onfinish: (() => void) | null; cancel(): void }[] = [];
  setAttribute(name: string, value: string) { this.attrs.set(name, value); }
  animate(frames: Keyframe[], options?: KeyframeAnimationOptions) {
    const duration = typeof options === "number" ? options : Number(options?.duration ?? 0);
    const delay = Number(options?.delay ?? 0);
    const animation = { frames, duration, delay, cancelled: false, onfinish: null, cancel() { this.cancelled = true; } };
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

void test("雪花仅响应空白处鼠标拖动；触底部分低弹渐隐、其余直接融入积雪", t => {
  const rand = t.mock.method(Math, "random", () => 0.2);
  let pending: FrameRequestCallback | undefined;
  let reads = 0;
  const view = Object.assign(new Events(), {
    Element: Particle, getComputedStyle: () => ({ transform: "" }),
    requestAnimationFrame(callback: FrameRequestCallback) { pending = callback; return 1; },
    cancelAnimationFrame() { pending = undefined; },
    DOMMatrixReadOnly: class { a = 1; b = 0; e = 50; f = 40; },
  });
  const doc = Object.assign(new Events(), { defaultView: view });
  const particle = new Particle();
  const attrs = new Set<string>();
  const surface = {
    toggleAttribute(name: string, force?: boolean) { if (force === false) attrs.delete(name); else attrs.add(name); },
    hasAttribute(name: string) { return attrs.has(name); },
    style: { setProperty() {} },
    ownerDocument: doc, get clientWidth() { reads++; return 1280; }, get clientHeight() { reads++; return 720; },
    querySelectorAll: () => [particle],
  };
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
    const released = particle.animations[1];
    const remaining = parseY(released.frames.at(-1)!.transform) - 100;
    assert.equal(released.delay, 0);
    assert.ok(Math.abs(released.duration - 9600 * remaining / (720 * 1.3)) < .1);
    // 命中弹跳分支（random=0.2 < 0.38）：低高度快速抛物线弹起并在弧线中渐隐
    const initial = bank;
    particle.animations[1].onfinish!();
    assert.ok(pending);
    pending(1);
    pending = undefined;
    assert.notEqual(bank, initial);
    assert.match(bank, /^M0 28 V/);
    const bounce = particle.animations[2];
    assert.equal(bounce.frames[0].transform, particle.animations[1].frames.at(-1)?.transform);
    assert.equal(bounce.frames[0].opacity, 1);
    assert.equal(bounce.frames.at(-1)?.opacity, 0);
    const touchdownY = parseY(bounce.frames[0].transform);
    const bounceYs = bounce.frames.map(frame => parseY(frame.transform));
    const lift = touchdownY - Math.min(...bounceYs);
    assert.ok(lift >= 3 && lift <= 12, `expected low bounce height 3..12px, got ${lift}`);
    assert.ok(bounce.duration >= 450 && bounce.duration <= 850, `duration=${bounce.duration}`);
    doc.emit("pointerdown", pointer);
    assert.equal(bounce.cancelled, false);
    bounce.onfinish!();
    assert.equal(particle.animations.length, 4);

    // 未命中弹跳分支（random=0.8 >= 0.38）：触底后不向上弹起，直接柔和沉入消散
    rand.mock.mockImplementation(() => 0.8);
    particle.animations[3].onfinish!();
    const directSettle = particle.animations[4];
    const settleStartY = parseY(directSettle.frames[0].transform);
    assert.ok(directSettle.frames.every(frame => parseY(frame.transform) >= settleStartY - 0.01));
    assert.equal(directSettle.frames.at(-1)?.opacity, 0);
    assert.equal(reads, 2, "all falls and landings reuse the measured surface");
  } finally { stop(); }
  assert.equal(pending, undefined);
  assert.equal(particle.animations[4].cancelled, true);
  assert.equal(particle.animations[4].onfinish, null);
  assert.equal(doc.listeners.size + view.listeners.size, 0);
});

void test("雪花按 Home Assistant 的节奏分段下落，视口变化时渐隐并按新高度保持节奏", async t => {
  t.mock.method(Math, "random", () => .5);
  const view = Object.assign(new Events(), {
    Element: Particle, getComputedStyle: () => ({ transform: "" }),
    DOMMatrixReadOnly: class { a = 1; b = 0; e = 50; f = 40; },
  });
  const doc = Object.assign(new Events(), { defaultView: view });
  const particle = new Particle();
  const attrs = new Set<string>();
  const cssVars = new Map<string, string>();
  const surface = {
    toggleAttribute(name: string, force?: boolean) { if (force === false) attrs.delete(name); else attrs.add(name); },
    hasAttribute(name: string) { return attrs.has(name); },
    style: { setProperty(name: string, value: string) { cssVars.set(name, value); } },
    ownerDocument: doc, clientWidth: 1280, clientHeight: 720, querySelectorAll: () => [particle],
  };
  const crystal = makeCrystal("dendrite");
  const stop = startSnowfall(surface as unknown as HTMLDivElement, { setAttribute() {} } as unknown as SVGPathElement, [crystal])!.stop;
  const checkFall = (index: number) => {
    const { duration, frames } = particle.animations[index];
    assert.equal(duration, 12000);
    assert.deepEqual(frames.map(frame => frame.offset), [0, .25, .5, .75, 1]);
    const y = frames.map(frame => parseY(frame.transform));
    assert.ok(y[0] < -.3 * surface.clientHeight && y[4] < surface.clientHeight && y[4] > .94 * surface.clientHeight);
    assert.deepEqual(y.slice(1).map((value, i) => Math.round((value - y[i]) * 100 / surface.clientHeight)), [40, 30, 25, 35]);
    const x = frames.map(frame => Number(/translate3d\(([-\d.]+)px/.exec(String(frame.transform))![1]));
    assert.deepEqual(x.map(value => Math.round(value - x[0])), [0, 10, -10, 10, 0]);
    assert.deepEqual(frames.map(frame => Number(/rotate\(([-\d.]+)deg/.exec(String(frame.transform))![1])), [0, 25, 50, 75, 100]);
  };
  try {
    checkFall(0);
    assert.equal(particle.animations[0].delay, 4000);
    const initialWidth = Number(particle.attrs.get("width"));
    assert.equal(cssVars.get("--snow-scale"), "1");
    assert.equal(attrs.has("data-snow-resizing"), false);
    surface.clientWidth = 1920;
    surface.clientHeight = 1080;
    view.emit("resize", {});
    assert.equal(attrs.has("data-snow-resizing"), true);
    await new Promise(resolve => setTimeout(resolve, 340));
    checkFall(1);
    assert.equal(particle.animations[1].delay, -6000);
    assert.equal(attrs.has("data-snow-resizing"), false);
    assert.ok(Number(cssVars.get("--snow-scale")) > 1.35);
    assert.ok(Number(particle.attrs.get("width")) > initialWidth * 1.3);
  } finally { stop(); }
  assert.equal(doc.listeners.size + view.listeners.size, 0);
});

void test("宿主自行过滤指针时不再监听文档，拖动、松手和取消与文档模式一致", () => {
  const view = Object.assign(new Events(), {
    Element: Particle, getComputedStyle: () => ({ transform: "" }),
    DOMMatrixReadOnly: class { a = 1; b = 0; e = 50; f = 40; },
  });
  const doc = Object.assign(new Events(), { defaultView: view });
  const particle = new Particle();
  const surface = { toggleAttribute() {}, style: { setProperty() {} }, ownerDocument: doc, clientWidth: 500, clientHeight: 400, querySelectorAll: () => [particle] };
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
