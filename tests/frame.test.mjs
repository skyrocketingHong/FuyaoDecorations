import assert from "node:assert/strict";
import test from "node:test";
import { readHostMessage } from "../dist/frame.js";
import { interactiveTargets } from "../dist/snow.js";

const parent = {};
// postMessage 结构化克隆后送达，这里用同样的方式核对线上形态。
const deliver = (data, source = parent) => readHostMessage({ data: structuredClone(data), source }, parent);

const pointer = { type: "decoration-pointer", phase: "down", x: 120, y: -4, pointerId: 1, buttons: 1 };

test("帧接收宿主的暂停状态与四个指针阶段", () => {
  assert.deepEqual(deliver({ type: "decoration-pause", paused: true }), { type: "decoration-pause", paused: true });
  assert.deepEqual(deliver({ type: "decoration-pause", paused: false }), { type: "decoration-pause", paused: false });
  for (const phase of ["down", "move", "up", "cancel"]) {
    assert.deepEqual(deliver({ ...pointer, phase }), { ...pointer, phase });
  }
  assert.deepEqual(deliver({ ...pointer, buttons: 0, pointerId: 0 }), { ...pointer, buttons: 0, pointerId: 0 });
});

test("来源不是直接父窗口或形状不符的消息一律丢弃", () => {
  assert.equal(deliver(pointer, {}), undefined);
  assert.equal(deliver(pointer, null), undefined);
  for (const data of [undefined, null, 0, "down", [], ["down"], {}, { type: "decoration" }, { type: "decoration-pointer" },
    { ...pointer, phase: "hover" }, { ...pointer, extra: 1 }, { ...pointer, phase: undefined },
    { ...pointer, x: Number.NaN }, { ...pointer, y: Number.POSITIVE_INFINITY }, { ...pointer, x: "120" }, { ...pointer, y: null },
    { ...pointer, pointerId: -1 }, { ...pointer, pointerId: 1.5 }, { ...pointer, pointerId: Number.MAX_SAFE_INTEGER + 2 },
    { ...pointer, buttons: -1 }, { ...pointer, buttons: 32 }, { ...pointer, buttons: 1.5 },
    { type: "decoration-pause" }, { type: "decoration-pause", paused: "true" }, { type: "decoration-pause", paused: 0 },
    { type: "decoration-pause", paused: true, extra: 1 }]) {
    assert.equal(deliver(data), undefined, JSON.stringify(data));
  }
});

test("保留自身输入的指针目标包含控件、嵌入帧和画面", () => {
  for (const target of ["button", "a", "input", "select", "iframe", "canvas", "video", "[tabindex]:not([tabindex='-1'])",
    "[contenteditable]:not([contenteditable=false])", "[role=button]"]) {
    assert.ok(interactiveTargets.split(/\s*,\s*/).includes(target), target);
  }
});
