<p align="center">
  <a href="README.md">English</a> | 简体中文
</p>

<h1 align="center">FuyaoDecorations</h1>

<p align="center">不依赖前端框架的网页季节动效、节庆插画、二十四节气场景与排班月历库。</p>

<p align="center">
  <img alt="版本 27.2.1" src="https://img.shields.io/badge/version-27.2.1-blue">
  <img alt="TypeScript ESM" src="https://img.shields.io/badge/TypeScript-ESM-3178C6">
  <img alt="Node.js >=22.13" src="https://img.shields.io/badge/Node.js-%3E%3D22.13-339933">
</p>

FuyaoDecorations 基于标准 DOM API 编写，不依赖 React、Svelte 或其他前端框架。内置 40 种装饰效果、46 条排班预设和 38 组插画，覆盖四季、二十四节气和常见节日，同时提供本地时间排班匹配与可交互月历组件。

## 核心特性

- **40 种效果与 46 条预设**：涵盖四季景致（`spring-blossoms`、`summer-pond`、`autumn-leaves`、`snowfall`）、二十四节气和 12 个节日，配套 38 组透明底 PNG 与 SVG 插画。
- **分层周界边饰**：12 种效果自带屏幕边缘装饰图，统一铺在动态图层下方。边饰按“季节在下、节气居中、节日在上”自动排序，与挂载先后无关；系统开启减少动态效果时自动保留静态边饰。
- **自动避让的角落布局与跨路由续播**：角落插画自动共享页面四角，发生冲突时优先换到对侧并按需镜像，四角占满后自动暂停等待。在单页应用中把容器放在常驻外壳里，切换路由时飘雪、飞行等动效不会中断。
- **本地时间排班与月历组件**：按指定时区的本地时间匹配四季、节气、公历、农历和每日时段。配套月历组件支持统计每日效果数量、合并本地生效时段、标记当前正在生效的效果，并可用方向键切换日期。
- **多种接入与发布方式**：既可以打成本地 npm 包给前端项目引入，也能生成带版本号的独立浏览器发布目录实现原子切换和回滚，还为隔离 iframe 宿主提供独立脚本文档入口。

## 环境要求

- **构建与打包**：Node.js 22.13 及以上，以及系统 `tar` 命令（`npm run pack` 使用）。
- **运行环境**：支持标准 DOM API 与 ES Modules 的现代浏览器。

## 快速开始

### 1. 构建并安装

在当前仓库运行测试并打包，然后把生成的 npm 压缩包复制到业务项目中安装：

```sh
npm ci
npm test
npm run pack
# 将 dist/fuyao-decorations-27.2.1.tgz 复制到业务项目后安装：
npm install --save-exact ./vendor/fuyao-decorations-27.2.1.tgz
```

### 2. 挂载装饰效果

在页面里准备一个全屏、固定定位且不拦截点击的覆盖层容器（`position: fixed; inset: 0; z-index: <高于页面最高层>; pointer-events: none`），把所有效果都挂进这个容器里。库内部会自动安排图层顺序、四角分配和边饰层级。

```ts
import { mountDecoration } from "fuyao-decorations";
import "fuyao-decorations/style.css";

const host = document.querySelector<HTMLElement>("#decorations")!;
const snow = mountDecoration(host, "snowfall");
const village = mountDecoration(host, "winter-village");

// 临时隐藏或冻结动画，不丢失当前进度
snow.setPaused(true);
snow.setPaused(false);

// 页面卸载或停用效果时销毁实例
village.destroy();
snow.destroy();
```

在单页应用中，建议把 `#decorations` 放在常驻布局外壳中，按效果 ID 保留已创建的实例，切页时动效即可连续播放。

### 3. 排班匹配与月历组件

使用 `fuyao-decorations/catalog` 读取内置效果目录和预设，使用 `fuyao-decorations/schedule` 按指定时区计算当前应显示的效果，使用 `fuyao-decorations/calendar-widget` 渲染排班月历：

```ts
import { mountDecorationCalendar } from "fuyao-decorations/calendar-widget";
import "fuyao-decorations/calendar-widget.css";

const calendar = mountDecorationCalendar(document.querySelector<HTMLElement>("#calendar")!, {
  locale: "zh-CN",
  timeZone: "Asia/Shanghai",
  rules: [
    { id: "winter", effect: "snowfall", enabled: true, schedule: { mode: "period", period: "winter" } },
  ],
  labels: new Map([["snowfall", "飘雪"]]),
});

// 宿主保存排班后刷新月历：
// calendar.update({ rules, labels });
// 离开页面时销毁：
// calendar.destroy();
```

月历会统计每天安排了多少种装饰；选中某一天后，列出每种效果当天的生效时段（跨午夜规则按日切分），并在今天标注当前正在运行的效果。支持使用方向键按天或按周移动焦点。

## 集成与发布方式

### 独立浏览器发布

如果宿主希望在浏览器中直接按版本加载装饰库，而不用每次重新安装 npm 包或重建站点，可以运行 `npm run build:browser` 生成 `browser-dist/<版本>/`（或直接解压 `dist/fuyao-decorations-browser-<版本>.tgz`）。目录内包含完整 ESM 模块、目录、排班、月历、样式和插画资源。

使用 `tools/publish-browser.mjs` 完成版本安装、原子切换和回滚：

```sh
# 安装版本目录并原子切换 current.json
node tools/publish-browser.mjs /path/to/decorations browser-dist/27.2.1

# 回滚到 versions/ 下已有的历史版本
node tools/publish-browser.mjs /path/to/decorations --activate 27.2.1
```

发布脚本会先校验文件摘要，再原子替换 `current.json`。部署时请对 `current.json` 设置 `Cache-Control: no-store`，对 `versions/<版本>/` 下的静态文件开启长期不可变缓存，并保留旧版本目录以供已打开页面和回滚使用。

### 隔离帧宿主集成

对于需要把单个效果隔离在独立 iframe 中运行的宿主：

- 声明 `"script": true` 的效果（`snowfall`、`fireworks`）会随包生成独立帧脚本 `dist/frames/<id>.js`。
- `fuyao-decorations/frame` 导出 `readHostMessage` 和 `interactiveTargets`，用于校验父窗口传入的 `decoration-pointer` 与 `decoration-pause` 消息。
- `fuyao-decorations/perimeter` 与 `fuyao-decorations/perimeter.css` 导出 `mountPerimeterFrame` 及配套样式，方便隔离宿主复用一致的边饰布局。

## 技术栈

| 类别 | 选型 |
| --- | --- |
| 运行时 | 标准 DOM API、ES Modules（无框架依赖） |
| 开发语言 | TypeScript 5.9 |
| 历法与时间 | `tyme4ts`（农历与二十四节气）、`@js-temporal/polyfill` |
| 构建与样式 | `tsc`、`esbuild`、`PostCSS` |
| 测试 | Node.js 内置测试运行器、`jsdom` |

## 架构

FuyaoDecorations 把装饰渲染、排班计算与宿主业务解耦：

- **库负责**：内置效果目录与预设、DOM 渲染、角落避让、周界边饰叠放、本地时间排班匹配以及月历展示。
- **宿主负责**：设置界面、排班持久化、权限控制、时区与主题管理，以及决定何时挂载、暂停或销毁实例。

```mermaid
flowchart LR
  Assets["packs/decoration.seasonal/（清单、预设与插画素材）"] --> Build["构建与打包（tools/）"]
  Core["src/（渲染、边饰、排班与月历）"] --> Build
  Entries["src/entries/（隔离帧脚本源码）"] --> Build
  Build --> Npm["npm 压缩包（dist/fuyao-decorations-*.tgz）"]
  Build --> Browser["独立浏览器发布包（browser-dist/版本/）"]
  Build --> Frames["独立帧脚本（dist/frames/*.js）"]
```

## 项目结构

```text
src/                         核心 ESM TypeScript 渲染器、排班匹配与月历组件
├── entries/                 独立 iframe 入口源码，打包至 dist/frames/
packs/decoration.seasonal/   效果清单、排班预设、节气生成器与素材包
└── assets/                  三层素材目录：season/、solar/、festival/
tools/                       资源索引、浏览器构建、打包与发布脚本
tests/                       渲染生命周期、层级、动效、日历与打包测试
licenses/                    第三方依赖许可证全文
```

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 编译 TypeScript、索引素材、处理样式并打包隔离帧入口 |
| `npm run build:browser` | 在 `browser-dist/<版本>/` 生成独立浏览器发布目录 |
| `npm test` | 构建并运行全部自动化测试 |
| `npm run pack` | 在 `dist/` 生成 npm 与浏览器双归档，并清理旧版本归档 |
| `npm run generate:solar` | 修改节气源图后重新生成对应样式表与 SVG |

## 来源与许可

插画来源、技术参考与第三方依赖说明见 [NOTICE.md](NOTICE.md)，依赖许可证全文保存在 [licenses/](licenses/)。

本包为私有包（`UNLICENSED`），未经明确授权仅保留项目内分发。

## AI 辅助开发

本项目在开发过程中使用生成式 AI 协助编码。

[![Vibe PR](https://raw.githubusercontent.com/fenxer/llm-things/main/stickers/vibe-pr.svg)](https://github.com/fenxer/llm-things/blob/main/stickers/vibe-pr.svg)
