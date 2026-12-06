<p align="center"><a href="README.md">English</a> · 简体中文</p>

<div align="center">
  <h1>FuyaoDecorations</h1>
  <p>适用于浏览器应用的四季动效、节庆插画和装饰排班月历。</p>
  <img alt="npm 版本 27.0.2" src="https://img.shields.io/badge/version-27.0.2-blue">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-ESM-blue">
</div>

## 快速开始

使用 Node 22.13 或更新版本构建。生成的 tarball 可以直接安装，或存入应用的依赖目录后以 `file:` 固定版本。

```sh
npm ci
npm test
npm pack
# 将包复制到使用方后，在使用方目录运行
npm install --save-exact ./vendor/fuyao-decorations-27.0.2.tgz
```

```ts
import { mountDecoration } from "fuyao-decorations";
import "fuyao-decorations/style.css";

const snow = mountDecoration(document.body, "snowfall");
const village = mountDecoration(document.body, "winter-village");

snow.setPaused(true);
snow.setPaused(false);
// 装饰宿主卸载时销毁两个实例。
village.destroy();
snow.destroy();
```

多层装饰按 DOM 顺序叠放，每个实例可以单独暂停和销毁。单页应用应在固定外壳挂载装饰，并按效果 ID 保留仍生效的实例，让雪花、飞行和其他动效跨路由延续。需要暂时隐藏时，调用 `setPaused(true)` 保留动画状态，再用 `setPaused(false)` 恢复。

## 排班与月历

`fuyao-decorations/catalog` 提供内置效果目录和预设。`fuyao-decorations/schedule` 按当地日期和时刻匹配规则，返回去重并保留叠放顺序的效果。排班支持四季、节气、公历、农历和时段。时区与排班保存由使用方管理。

```ts
import { mountDecorationCalendar } from "fuyao-decorations/calendar-widget";
import "fuyao-decorations/calendar-widget.css";

const calendar = mountDecorationCalendar(document.querySelector<HTMLElement>("#calendar")!, {
  locale: "zh-CN",
  timeZone: "Asia/Shanghai",
  rules: [{ id: "winter", effect: "snowfall", enabled: true, schedule: { mode: "period", period: "winter" } }],
  labels: new Map([["snowfall", "飘雪"]]),
});

// 使用方保存排班后更新显示。
// calendar.update({ rules, labels });
// 离开页面时调用 calendar.destroy()。
```

月历统计每个日期安排了多少种装饰。选中日期后，每种装饰只列一次，并显示当地生效时段。跨午夜的排班按日期拆开。选中今天时，明细按指定时区标记当前生效的装饰。方向键可逐日或逐周移动。

## 构建与维护

| 路径 | 内容 |
|---|---|
| `src/` | ESM TypeScript 动效、排班匹配和月历 |
| `packs/decoration.festivals/` | 节日插画、节气生成器及预设 |
| `packs/decoration.snow/` | 四季素材及预设 |
| `tools/build-resources.mjs` | 生成资源地址索引和浏览器样式 |
| `tests/` | 日历、渲染生命周期、叠放以及动效测试 |

编辑节气画稿后运行 `npm run generate:solar`。通过 `npm test` 后打包，将各使用方更新到同一份 tarball。机器人平台的签名装饰归档也读取包内资源。

模块基于标准 DOM API，包含 40 种效果、46 条预设和 38 幅 SVG，适用于 React、Svelte 和普通浏览器应用。各应用管理自己的配置界面、权限和持久化。[素材来源和依赖许可](NOTICE.md)
