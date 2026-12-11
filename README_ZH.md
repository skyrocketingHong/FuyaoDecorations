<p align="center"><a href="README.md">English</a> · 简体中文</p>

<div align="center">
  <h1>FuyaoDecorations</h1>
  <p>适用于浏览器应用的四季动效、节庆插画和装饰排班月历。</p>
  <img alt="npm 版本 27.2.1" src="https://img.shields.io/badge/version-27.2.1-blue">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-ESM-blue">
</div>

## 快速开始

使用 Node 22.13 或更新版本和 `tar` 打包。`npm run pack` 将 npm 包和独立浏览器归档写入 `dist/`，两份新包就绪后清理该目录中 FuyaoDecorations 的旧归档。将 npm 包复制到使用方，并用 `file:` 依赖固定版本。

```sh
npm ci
npm test
npm run pack
# 将 dist/fuyao-decorations-27.2.1.tgz 复制到使用方的 vendor 目录，再在使用方目录运行。
npm install --save-exact ./vendor/fuyao-decorations-27.2.1.tgz
```

```ts
import { mountDecoration } from "fuyao-decorations";
import "fuyao-decorations/style.css";

// 所有效果共用一个容器：固定定位，高于应用自身的最高层，不拦截输入。
const host = document.querySelector<HTMLElement>("#decorations")!;
const snow = mountDecoration(host, "snowfall");
const village = mountDecoration(host, "winter-village");

snow.setPaused(true);
snow.setPaused(false);
// 装饰宿主卸载时销毁两个实例。
village.destroy();
snow.destroy();
```

所有效果挂进同一个容器，容器放在常驻外壳里。模块在容器内部自行安排图层和周界边饰的顺序，宿主只需让容器高于自身的最高层：`position: fixed; inset: 0; z-index: <高于自身最高层>; pointer-events: none`。

角落装饰共用文档的四个角。装饰生效期间保留已分配的位置，首选角占用时优先尝试对侧，四角均占用时暂停等待。内置插画换边时可镜像。每个实例可以单独暂停和销毁。单页应用应在固定外壳挂载装饰，并按效果 ID 保留仍生效的实例，让雪花、飞行和其他动效跨路由延续。需要暂时隐藏时，调用 `setPaused(true)` 保留动画状态，再用 `setPaused(false)` 恢复。

## 周界边饰

效果可以附带周界边饰：素材目录下效果自己目录内命名为 `<id>-top.png`、`<id>-left.png`、`<id>-right.png` 和 `<id>-bottom.png` 的透明 PNG，单张小于 256 KiB。构建时登记效果已有的边，`mountDecoration` 把它们挂在图层下方的台内，同一容器的边饰共用这一个台，飘落花瓣、雪花、烟花和角标主景位于其上。12 个效果提供边饰：季节效果 `spring-blossoms`、`snowfall` 和 `autumn-leaves` 各四边，`summer-pond` 三边，底边沿用原有荷塘岸景；节日效果 `winter-village` 和 `lantern-court`；节气 `solar-dongzhi`、`solar-xiaohan`、`solar-dahan`、`solar-lichun`、`solar-yushui` 和 `solar-jingzhe`。

顶边和底边各用同一张图从左右两端各挂一次。宽屏断点之下只显示左半，按原图比例铺满整条边。视口宽度达到 1280px，或宽度达到 960px 且纵横比不小于 18:10 时，两半同时显示，按荷塘岸景的响应宽度各自贴紧一侧，向中间渐隐，边饰的两端不会缩离视口，也不会在中间留下切口。左右边饰紧贴两侧垂直居中，窄屏下收窄退让。系统允许动态时，边饰有缓慢的微摆，同一横边的两半相位一致。

周界容器在台内取所属层级的 `z-index`，与宿主的挂载顺序无关：季节（`spring-blossoms`、`summer-pond`、`autumn-leaves`、`snowfall`）在下，节气居中，节日在上。同一容器里的节气或节日装饰显示时，季节周界退居背景；节日装饰显示时，节气周界淡化并与节日错开摆动相位。

减少动态时边饰保留、微摆停止。原本只有动效的效果（如 `spring-blossoms`）此时只显示边饰，因此它在有边饰后 `supportsReducedMotion` 返回 `true`。

`fuyao-decorations/perimeter` 导出 `mountPerimeterFrame(root, id, frameLayers, tier)`，`fuyao-decorations/perimeter.css` 保存边饰的布局和动效，供按效果逐帧隔离、自行写帧文档的宿主复用。

## 隔离帧入口

效果在目录中声明 `"script": true` 时，随包交付独立的帧内入口 `dist/frames/<id>.js`。按效果逐帧隔离的宿主只更新自己的归档即可更新效果，不必把渲染器编进宿主：宿主在帧文档里写入主题和无脚本回退，把入口作为帧内唯一的脚本，并让帧保持无网络、无存储、无凭据，也没有通往应用的桥。

入口只接收直接父窗口的两种消息，其余一律丢弃：

| 消息 | 字段 |
|---|---|
| `decoration-pointer` | `phase`（`down`、`move`、`up`、`cancel`）、`x`、`y`、`pointerId`、`buttons` |
| `decoration-pause` | `paused` |

宿主只为鼠标主键在控件、嵌入帧和画面之外的按下转发指针位置。`fuyao-decorations/frame` 导出这份目标清单 `interactiveTargets` 和消息读取函数 `readHostMessage`。帧不向宿主发送消息。`snowfall` 用绘制的雪场替换回退雪花，并通过这些消息接收拖动；`fireworks` 在静态插画前加入画布，首帧绘制后由画布接管。两个入口都从文档根的 `data-motion-paused` 读取初始暂停状态，系统开启减少动态效果时停在回退。

`snowfall` 的 SVG 角部霜花让位给沿同一条边挂载的周界边饰。在 `snowfall` 帧旁挂载了边饰的宿主，把带边饰的边以空格分隔写入文档根的 `data-plated-edges`（取值为 `top` 和 `bottom`），入口随即不再绘制这些边上的角部霜花，霜花不会出现两遍。

## 独立发布浏览器模块

解压 `dist/fuyao-decorations-browser-<版本>.tgz`，或运行 `npm run build:browser` 在本地生成 `browser-dist/<版本>/`。版本目录内含 ESM 模块、效果目录、排班、月历、样式和插画。浏览器可直接加载对应版本，宿主无需安装 npm 包或重新构建。部署时可将独立发布目录映射到同源 `/decorations/`。

```sh
# 以受信发布目录的运维账号执行。
node tools/publish-browser.mjs /srv/fuyao-admin/decorations browser-dist/27.2.1
# 回滚时指定 versions/ 下已安装的完整历史版本。
node tools/publish-browser.mjs /srv/fuyao-admin/decorations --activate 27.2.1
```

发布工具校验文件摘要并原子替换 `current.json`。重新激活已安装的同版本时，文件内容必须一致。指针使用 `Cache-Control: no-store`，版本化文件可长期缓存。宿主为每份页面文档读取一次指针，加载 `versions/<版本>/index.js` 和 `versions/<版本>/style.css` 后启用该版本。保留历史版本以供已打开的页面和回滚使用。FuyaoManager 加载失败时使用随站内置包。发布目录由运维管理，独立于网站构建目录和用户上传目录。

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
| `src/entries/` | 帧内入口源码，打包为 `dist/frames/<id>.js` |
| `packs/decoration.seasonal/` | 四季节景统一素材包，包含四季动效、节庆及节气插画、生成器和预设 |
| `tools/build-resources.mjs` | 生成资源地址索引、浏览器样式和帧内入口 |
| `tools/pack-layout.mjs` | 素材包资源的目录布局和各构建共用的读取函数 |
| `tests/` | 日历、渲染生命周期、叠放、动效和帧消息测试 |

每个效果的全部文件放在 `packs/decoration.seasonal/assets/` 下自己的目录里，共三层：`season/spring`、`season/summer`、`season/autumn` 和 `season/winter` 放四季节景，`solar/<节气>` 放二十四节气，`festival/<效果ID>` 放节日效果，`decorations.json` 留在根目录。顶层目录名就是效果的周界层级。文件不在效果自己的目录下、两个目录共用同一文件名，或文件不属于任何效果时，构建失败；使用方因此可以按文件名定位包内资源，并保留它所在的目录。

编辑节气画稿后运行 `npm run generate:solar`，脚本把样式写入该节气的目录；没有 PNG 画稿的节气同时写入 SVG。通过 `npm test` 后再打包。固定 npm 依赖的宿主共用同一份 tarball，支持独立加载的宿主使用对应源码版本生成浏览器发布包。机器人平台的签名装饰归档同样读取包内资源和帧内入口。

模块基于标准 DOM API，包含 40 种效果、46 条预设和 38 组插画（透明底 PNG 与 SVG），适用于 React、Svelte 和普通浏览器应用。各应用管理自己的配置界面、权限和持久化。[素材来源和依赖许可](NOTICE.md)
