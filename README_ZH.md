<p align="center">
  <a href="README.md">English</a> | 简体中文
</p>

<h1 align="center">FuyaoDecorations</h1>

<p align="center">不依赖前端框架的网页季节动效、节庆插画、二十四节气场景与排班月历库。</p>

<p align="center">
  <img alt="版本 27.4.3" src="https://img.shields.io/badge/version-27.4.3-blue">
  <img alt="TypeScript ESM" src="https://img.shields.io/badge/TypeScript-ESM-3178C6">
  <img alt="Node.js >=22.13" src="https://img.shields.io/badge/Node.js-%3E%3D22.13-339933">
</p>

FuyaoDecorations 基于标准 DOM API 编写，不依赖 React、Svelte 或其他前端框架。内置 40 种装饰效果、48 条排班预设和 38 组插画，覆盖四季、二十四节气和常见节日，同时提供本地时间排班匹配与可交互月历组件。

## 核心特性

- **40 种效果与 48 条预设**：涵盖四季景致（`spring-blossoms`、`summer-pond`、`autumn-leaves`、`snowfall`）、二十四节气和常见节日，配套 38 组透明底 PNG 与 SVG 插画。
- **节日排班**。冬季只排飘雪。每年 12 月 24 日 18 时起，雪夜松舍、圣诞老人飞越和飘雪持续至圣诞节结束。12 月 31 日 18 时起，跨年烟花接续元旦排班。农历除夕和春节的烟花仍按农历触发。默认排班已移除每日晚间烟花。
- **叠加与黑白悼念**。季节、节气和节日可同时展示，三者重合时调淡季节与节气边饰，保留节日主体。12 月 13 日默认只展示黑白悼念。排班或普通展示启用的黑白悼念生效期间，其他装饰暂停，结束后按原设置恢复。月历只统计排班，按实际生效时段扣除悼念占用的时间。
- **冬季与圣诞节**：飘雪和雪夜松舍共用从底部向上渐隐的松枝与红金星花纹理。雪花按 Home Assistant 的四段速度下落，每次用时 8 至 16 秒，触底后回弹或融入积雪。
- **分层周界边饰**：12 种效果自带屏幕边缘装饰图，统一铺在动态图层下方。边饰按“季节在下、节气居中、节日在上”自动排序，与挂载先后无关；系统开启减少动态效果时自动保留静态边饰。
- **自动避让的角落布局与跨路由续播**：角落插画自动共享页面四角，发生冲突时优先换到对侧并按需镜像，四角占满后自动暂停等待。在单页应用中把容器放在常驻外壳里，切换路由时飘雪、飞行等动效不会中断。
- **本地时间排班与月历组件**：按指定时区的本地时间匹配四季、节气、公历、农历和每日时段。配套月历组件支持统计每日效果数量、合并本地生效时段、标记当前正在生效的效果，并可用方向键切换日期。
- **排班与普通展示独立开关、可共存**：排班装饰与普通展示可分别开关，也可同时开启。普通展示按手动设定的优先级（数组越靠前优先级越高）展示，支持添加、删除与重排，跨来源按效果去重，重排或切换开关时仍在展示的效果不重新挂载。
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
# 将 dist/fuyao-decorations-27.4.3.tgz 复制到业务项目后安装：
npm install --save-exact ./vendor/fuyao-decorations-27.4.3.tgz
```

### 2. 挂载装饰效果

在同一文档中准备两个全屏容器。后景放在页面底色或背景图与正文之间，前景保持在界面最上方。两个容器各自建立层叠上下文，不拦截点击。示例中的层级数值可按宿主布局调整。

```css
#decoration-background, #decorations { position: fixed; inset: 0; pointer-events: none; }
#decoration-background { z-index: 0; }
#content { position: relative; z-index: 1; }
#decorations { z-index: 1000; }
```

为所有效果传入同一个 `backgroundHost`，四周边饰、角落插画和荷塘岸景就会出现在正文下方。飘雪、落花、落叶、烟花与圣诞雪橇仍在前景。省略 `backgroundHost` 时沿用原来的单层容器。

```ts
import { mountDecoration } from "fuyao-decorations";
import "fuyao-decorations/style.css";

const host = document.querySelector<HTMLElement>("#decorations")!;
const backgroundHost = document.querySelector<HTMLElement>("#decoration-background")!;
const snow = mountDecoration(host, "snowfall", { backgroundHost });
const village = mountDecoration(host, "winter-village", { backgroundHost });

// 临时隐藏或冻结动画，不丢失当前进度
snow.setPaused(true);
snow.setPaused(false);

// 页面卸载或停用效果时销毁实例
village.destroy();
snow.destroy();
```

在单页应用中，建议把两个容器都放在常驻布局外壳中，按效果 ID 保留已创建的实例，切页时动效即可连续播放。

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

### 4. 排班与普通展示共存

使用 `fuyao-decorations/display`（包根入口 `fuyao-decorations` 和独立浏览器版 `index.js` 也导出了同样的接口）在两个独立开关下计算应展示的效果，再用 `mountDecorationStage` 渲染合并结果。本库不读写任何偏好存储，也不提供设置界面：开关状态、添加/删除/排序控件、持久化、时区选择和定时刷新全部由调用方负责。

```ts
import { mountDecorationStage } from "fuyao-decorations";
import { decorationPacks } from "fuyao-decorations/catalog";
import { normalizeManualDecorationItems, selectDisplayEffects, type ManualDecorationItem } from "fuyao-decorations/display";
import type { DecorationRule } from "fuyao-decorations/schedule";
import "fuyao-decorations/style.css";

// 开关状态与列表顺序由宿主保存；数组顺序即手动优先级（下标 0 最高）。
let scheduleEnabled = true;
let manualEnabled = true;
let rules: readonly DecorationRule[] = [
  { id: "winter", effect: "snowfall", enabled: true, schedule: { mode: "period", period: "winter" } },
];
let manualItems: ManualDecorationItem[] = normalizeManualDecorationItems([
  { id: "pin-pond", effect: "summer-pond" },
  { id: "pin-snow", effect: "snowfall" },
]);
const availableEffects = new Set(decorationPacks.flatMap(pack => pack.effects.map(effect => effect.id)));

const host = document.querySelector<HTMLElement>("#decorations")!;
const stage = mountDecorationStage(host, {
  backgroundHost: document.querySelector<HTMLElement>("#decoration-background")!,
  reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
});

function syncDecorations() {
  const effects = selectDisplayEffects({ rules, scheduleEnabled, manualItems, manualEnabled }, availableEffects);
  stage.update({ effects });
}
syncDecorations();

// 在宿主的设置回调里修改上述变量后调用 syncDecorations()：
// - 排班开关：scheduleEnabled = next;
// - 普通展示开关：manualEnabled = next;
// - 添加：manualItems = normalizeManualDecorationItems([...manualItems, { id: "pin-lantern", effect: "lantern-court" }]);
// - 删除：manualItems = manualItems.filter(item => item.id !== "pin-pond");
// - 优先级排序：把条目移动到 manualItems 的新下标位置；
// - 会话级暂停：stage.update({ effects: selectDisplayEffects({ rules, scheduleEnabled, manualItems, manualEnabled }, availableEffects), paused });
// - 卸载：stage.destroy();
```

- **两个开关互不影响**：`scheduleEnabled` 默认 `true`，`manualEnabled` 默认 `false`。`scheduleEnabled` 设为 `false` 后即使规则命中也不显示任何排班装饰；`manualEnabled` 设为 `false` 后普通展示列表不生效。两者都为 `false` 时 `selectDisplayEffects` 返回 `[]`。
- **普通展示列表与优先级**：`normalizeManualDecorationItems` 校验列表项 `id` 和 `effect` 的格式，按 `id` 和 `effect` 分别去重（保留首次出现即优先级最高的那一项），单条 `enabled` 缺省归一为 `true`，并保留格式合法但当前未安装包的效果 ID（便于设置页显示不可用项）。`selectDisplayEffects` 再按 `availableEffects` 和 `item.enabled !== false` 过滤实际可展示的效果。
- **共存合并顺序**：除黑白悼念独占的时段外，两个开关同时打开时，普通展示条目按给定优先级在前，排班当前命中的效果（沿用 `selectDecorationRules` 顺序，遵循规则 `enabled`、`dateRange` 和 `now`）追加在后。同一效果同时被两边选中只展示一次。传入 `now`（如宿主按时区换算好的本地 `PlainDateTime`）可按指定时刻计算。
- **共享舞台展示**：`mountDecorationStage` 在挂载时指定前景和可选的后景容器，排班与普通展示的周界层级和 CSS 融合规则跨来源生效。调整优先级顺序、关闭其中一个来源或增删条目时，仍在列表中的效果保留原有实例和 DOM 节点（动效不中断）。图层与同层级周界的 DOM 顺序跟随 `effects` 数组顺序（跨层级周界仍保持 `season < solar < festival`），排在前面的条目优先申请空闲角落且不抢占已就位的角落分配。`paused` 原位更新，`reducedMotion` 变化时会重建内部实例（与减动重渲染一致）。
- **自绘或 iframe 舞台**：每个效果在独立 iframe 或自有布局中渲染的宿主，可以只调用 `selectDisplayEffects` 拿到有序 ID 列表，再交给自己的布局和 `allocateDecorationCorners` 使用。单个挂载时也可直接用 `MountOptions.priority` 和 `DecorationHandle.setPriority` 控制空闲角落的竞争顺序。

## 集成与发布方式

### 自动发布

27.4.3（1E1）补齐了两个归档的构建信息。`npm run version:check` 核对根目录 `package.json` 中的版本、`buildTrain`、`build` 和锁文件。年度 27 对应第 1 代，第二段从 0 开始依次对应 A、B、C，Z 后接 AA。补丁版沿用构建列车并递增序号。仅 Beta 设置 `betaFrom`，序号前加 9，禁止作为正式版发布。浏览器包的 `release.json` 增加 `buildNumber` 和 `channel`。原有版本地址和回滚流程保持不变。

[GitHub Actions](.github/workflows/release.yml) 在拉取请求和 `main` 推送时先执行 `npm test`，再执行 `npm run pack`。构包会解开两个实际归档，核对 npm 导出、隔离帧、浏览器文件摘要、入口和效果目录。校验全部通过后才清理旧归档。

当推送到 `main` 的提交包含 `chore(release): Y.M.P` 时，流水线用本次推送的最终提交发布。多次升版合并推送时，主线最后一条发布标题必须与当前版本和锁文件一致。也可以推送指向 `main` 历史提交的同版本 `vY.M.P` 标签，或在 `main` 手动运行工作流并填写完整版本。每个版本只用一种方式。

正式发布以 `vY.M.P` 为标签，包含 `fuyao-decorations-Y.M.P.tgz`、`fuyao-decorations-browser-Y.M.P.tgz` 和 `SHA256SUMS`。只有发布作业可写入仓库。它会在草稿阶段核对 GitHub 返回的三个资产摘要，发布后再次核对。已有发布、同名草稿、指向其他提交的标签或比现有稳定版更旧的版本都会中止发布。失败时先核对草稿、标签和摘要，保留已发布版本。工作流只在本项目的 GitHub Releases 分发，不向 npm 注册表上传。

FuyaoManager 的“平台更新 → 装饰包”使用稳定版的浏览器归档。发布归档不会自动切换运行中的站点。

### 独立浏览器发布

如果宿主希望在浏览器中直接按版本加载装饰库，而不用每次重新安装 npm 包或重建站点，可以运行 `npm run build:browser` 生成 `browser-dist/<版本>/`（或直接解压 `dist/fuyao-decorations-browser-<版本>.tgz`）。目录内包含完整 ESM 模块、目录、排班、月历、样式和插画资源。

使用 `tools/publish-browser.mjs` 完成版本安装、原子切换和回滚：

```sh
# 安装版本目录并原子切换 current.json
node tools/publish-browser.mjs /path/to/decorations browser-dist/27.4.3

# 回滚到 versions/ 下已有的历史版本
node tools/publish-browser.mjs /path/to/decorations --activate 27.4.1
```

发布脚本会先校验文件摘要，再原子替换 `current.json`。部署时请对 `current.json` 设置 `Cache-Control: no-store`，对 `versions/<版本>/` 下的静态文件开启长期不可变缓存，并保留旧版本目录以供已打开页面和回滚使用。

### 隔离帧宿主集成

对于需要把单个效果隔离在独立 iframe 中运行的宿主：

- 声明 `"script": true` 的效果（`snowfall`、`fireworks`）会随包生成独立帧脚本 `dist/frames/<id>.js`。
- `fuyao-decorations/frame` 导出 `readHostMessage` 和 `interactiveTargets`，用于校验父窗口传入的 `decoration-pointer` 与 `decoration-pause` 消息。
- `fuyao-decorations/perimeter` 与 `fuyao-decorations/perimeter.css` 导出 `mountPerimeterFrame` 及配套样式，方便隔离宿主复用一致的边饰布局。
- 每个边饰各用一个 iframe 时，在帧内 `html` 上标记 `data-no-winter-pattern`，在共享后景容器上添加 `fuyao-winter-pattern` 类，并在直接子帧上设置 `data-frame-effect` 和暂停时的 `data-paused`。这样冬季与圣诞节只绘制一次纹理。样式内嵌 SVG，需要允许 `img-src data:`。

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

- **库负责**：内置效果目录与预设、DOM 渲染、角落避让、周界边饰叠放、本地时间排班匹配、普通展示与排班的合并选取及共享舞台排序，以及月历展示。
- **宿主负责**：设置界面（含展示开关与普通列表的增删排序）、开关与列表持久化、权限控制、时区选择与排班定时器、主题管理，以及会话级暂停或卸载时机。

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
