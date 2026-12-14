# FuyaoDecorations

- 四季动效、节庆和节气装饰统一使用 `decoration.seasonal`。效果目录、预设、SVG 和对应 CSS 以 `packs/decoration.seasonal/assets/` 为权威。节气分层源位于 `packs/decoration.seasonal/`，从生成脚本更新节气素材。
- 素材按效果分目录，全部文件放在 `assets/` 下自己的目录里，共三层：`season/<spring|summer|autumn|winter>` 放四季节景，`solar/<节气拼音>` 放二十四节气，`festival/<效果ID>` 放节日效果；顶层目录名等于效果的周界层级，`decorations.json` 留在根目录。文件名保持 `<效果ID>-*`，周界 PNG 随效果走。目录布局和读取函数在 `tools/pack-layout.mjs`：文件不在效果自己的目录下、两个目录共用同一文件名或文件不属于任何效果时构建失败，下游因此可按文件名定位包内资源。
- 浏览器渲染、排班匹配和月历属于共享库。认证、配置保存、主题、时区与装饰层的启停交由宿主。配置中的效果 ID 和预设 ID 参与持久化，更新时保持兼容。
- 月历时段沿用渲染器的排班匹配规则，在当地日期内合并同一效果的重叠或相邻时段。宿主负责排班编辑、列表筛选与排序交互。
- 宿主在同文档导航期间保留仍生效的装饰节点和实例。需要临时隐藏时暂停原实例，排班停用或宿主卸载时再销毁。
- 发布前执行 `npm test` 和 `npm run pack`。本地 npm 包和浏览器归档统一输出到 `dist/`，两种归档均生成成功后清理本项目的旧归档。固定依赖使用同一份 npm tarball。独立浏览器发布由权威源码生成，按完整版本目录安装并原子切换指针，保留历史目录供已打开页面和回滚使用。消费方不修改包内生成物。
- 共享渲染器与机器人平台复用角落分配。左上和左下均可作为首选或避让位置，保留活动实例的已分配角落。浏览器发布的元数据不得破坏签名资源包的既有清单契约。
- 声明 `script` 的效果以 `src/entries/<效果ID>.ts` 为帧内入口源码，构建时打包为 `dist/frames/<效果ID>.js` 随 npm 包交付，不手工修改。帧只接收直接父窗口的指针和暂停消息；输入过滤、隔离、凭据与网络边界由宿主负责。`snowfall` 入口另从文档根的 `data-plated-edges`（空格分隔的 `top`、`bottom`）读取宿主在帧旁挂了边饰的边，这些边上的 SVG 角部霜花不再绘制；在帧旁挂载周界的宿主须写入该标记。
- 帧内脚本文本受宿主准入约束，构建时逐条校验：不超过 32 KiB，不含 CR、其他控制字符和 `</script`，也不含 `<!--` 之后出现的 `<script`。宿主把脚本内联进帧文档并以 SHA-256 哈希限定可执行内容，这几种文本会让解析器改写脚本范围。
- 周界边饰以 `<效果ID>-{top,left,right,bottom}.png` 放在效果自己的素材目录下，单张小于 256 KiB，构建时登记为 `artworkFrameLayers`。四个边名是保留键，不计入双层插画和场景图层的判定；无 `illustration` 的效果同样可以带边饰，存在哪些边就挂载哪些边。`summer-pond` 的底边沿用原荷塘岸景，不提供 `-bottom.png`。挂载器与样式在 `src/perimeter.ts`、`src/perimeter.css`，经 `fuyao-decorations/perimeter` 供隔离帧宿主复用。
- 顶边和底边各由左右两半挂载（`perimeter-top-left`、`perimeter-top-right`、`perimeter-bottom-left`、`perimeter-bottom-right`，同一 PNG 地址）：宽屏断点（`min-width: 1280px`，或 `min-width: 960px` 且 `min-aspect-ratio: 18/10`）之下只显示左半并铺满整条边，不设 `max-height`、`object-fit` 缩放或 `margin-inline: auto`；断点之上两半各贴一侧，向中间渐隐。两半共用一条动效规则以保证同相位。改动边饰类名或布局时同步 `tests/perimeter.test.ts`、`tests/mount.test.mjs` 与各宿主的断言。
- 宿主把所有效果挂进同一个覆盖层容器，容器 `position: fixed` 且 `z-index` 高于宿主自身的最高层；图层和周界的顺序由模块在容器内安排，宿主不为单个效果调整层级。周界共用容器内唯一的 `.fuyao-perimeter-stage`（`z-index: 39`，紧贴图层 40 下方），周界容器在台内按层级取 1、2、3。层级为 season（`spring-blossoms`、`summer-pond`、`autumn-leaves`、`snowfall`）、solar（`solar-*`）、festival（其余）。同一容器里有节气或节日装饰正在显示时季节周界退居，节日显示时节气周界淡化；规则写在 `src/layer.css`，用 `:has(> …)` 匹配容器的直接子图层。周界与图层插画同享透明度，微动效只在允许动态时开启；减动时仅有动效的效果保留静态边饰，不挂载飘花和雪场。
- README 保持英文与简体中文两个入口。插画及技术参考来源写入 NOTICE。未经明确授权，保留项目内分发。

## 规则维护

- 只记录可公开的项目约定，使用仓库相对路径和脱敏示例。个人设置、真实设备标识、凭据、内部地址及现场运维记录留在仓库外。提交前核对差异及引用文件，保留必要的验证与安全约束。
