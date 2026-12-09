import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";

const script = (id: string) => readFileSync(new URL(`../dist/frames/${id}.js`, import.meta.url), "utf8");

// 宿主写入的帧文档：静态回退和文档根上的初始暂停状态。
function frame(body: string, reduced: boolean, paused = false) {
  const { window } = new JSDOM(`<!doctype html><html${paused ? ' data-motion-paused="true"' : ""}><head></head><body>${body}</body></html>`,
    { runScripts: "outside-only", pretendToBeVisual: true });
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes("prefers-reduced-motion"), media: query,
    addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  return window;
}

const fallback = '<span class="decoration-item"><span class="decoration-particle"></span></span>';

void test("落雪帧内入口用绘制的雪场替换静态回退，并跟随宿主的暂停状态", () => {
  const window = frame(`<main data-decoration-parts>${fallback}</main>`, false);
  const doc = window.document;
  window.eval(script("snowfall"));
  try {
    assert.equal(doc.querySelectorAll(".decoration-item").length, 0);
    assert.ok(doc.head.querySelector("style")?.textContent?.includes(".platform-snowfield"));
    assert.ok(doc.querySelectorAll(".platform-snow-crystal").length > 0);
    assert.ok(doc.querySelectorAll(".platform-snow-crystal[data-snow-dust]").length > 0);
    assert.ok(doc.querySelector(".platform-snowbank"));
    assert.ok(doc.querySelector(".platform-snowbank-crest"));
    assert.equal(doc.querySelectorAll(".platform-frost").length, 4);
    assert.equal(doc.querySelector(".platform-snowfield")?.hasAttribute("data-snow-paused"), false);
    // jsdom 没有逐帧动画，落雪走样式动画回退，暂停只切换播放状态。
    const send = (data: unknown, source: unknown = window) =>
      window.dispatchEvent(new window.MessageEvent("message", { data, source }));
    send({ type: "decoration-pause", paused: true });
    assert.equal(doc.querySelector(".platform-snowfield")?.hasAttribute("data-snow-paused"), true);
    send({ type: "decoration-pause", paused: false }, {});
    assert.equal(doc.querySelector(".platform-snowfield")?.hasAttribute("data-snow-paused"), true);
    send({ type: "decoration-pause", paused: false });
    assert.equal(doc.querySelector(".platform-snowfield")?.hasAttribute("data-snow-paused"), false);
  } finally { window.close(); }
});

void test("落雪帧内入口以文档根的暂停标记作为初始状态，减少动态效果时保留静态回退", () => {
  const paused = frame(`<main data-decoration-parts">${fallback}</main>`, false, true);
  paused.eval(script("snowfall"));
  try {
    assert.equal(paused.document.querySelector(".platform-snowfield")?.hasAttribute("data-snow-paused"), true);
  } finally { paused.close(); }
  const reduced = frame(`<main data-decoration-parts>${fallback}</main>`, true);
  reduced.eval(script("snowfall"));
  try {
    assert.equal(reduced.document.querySelectorAll(".decoration-item").length, 1);
    assert.equal(reduced.document.querySelector(".platform-snowfield"), null);
    assert.equal(reduced.document.head.querySelector("style"), null);
  } finally { reduced.close(); }
});

void test("烟花帧内入口把画布放在静态插画之前，减少动态效果时只有插画", () => {
  const window = frame('<div class="decoration-corner-art"><img class="decoration-illustration" alt=""></div>', false);
  const doc = window.document;
  window.eval(script("fireworks"));
  try {
    const canvas = doc.querySelector("canvas.decoration-fireworks");
    assert.ok(canvas);
    assert.equal(canvas.nextElementSibling?.className, "decoration-corner-art");
    // jsdom 没有尺寸观察器，画布保持未就绪，插画不会被隐藏。
    assert.equal(canvas.hasAttribute("data-fireworks-ready"), false);
  } finally { window.close(); }
  const reduced = frame('<img class="decoration-illustration" alt="">', true);
  reduced.eval(script("fireworks"));
  try {
    assert.equal(reduced.document.querySelector("canvas"), null);
    assert.ok(reduced.document.querySelector(".decoration-illustration"));
  } finally { reduced.close(); }
});
