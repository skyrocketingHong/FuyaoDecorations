# FuyaoDecorations

- 四季动效、节庆和节气装饰统一使用 `decoration.seasonal`。效果目录、预设、SVG 和对应 CSS 以 `packs/decoration.seasonal/assets/` 为权威。节气分层源位于 `packs/decoration.seasonal/`，从生成脚本更新节气素材。
- 浏览器渲染、排班匹配和月历属于共享库。认证、配置保存、主题、时区与装饰层的启停交由宿主。配置中的效果 ID 和预设 ID 参与持久化，更新时保持兼容。
- 月历时段沿用渲染器的排班匹配规则，在当地日期内合并同一效果的重叠或相邻时段。宿主负责排班编辑、列表筛选与排序交互。
- 宿主在同文档导航期间保留仍生效的装饰节点和实例。需要临时隐藏时暂停原实例，排班停用或宿主卸载时再销毁。
- 发布前执行 `npm test` 和 `npm run pack`。本地 npm 包和浏览器归档统一输出到 `dist/`，两种归档均生成成功后清理本项目的旧归档。固定依赖使用同一份 npm tarball。独立浏览器发布由权威源码生成，按完整版本目录安装并原子切换指针，保留历史目录供已打开页面和回滚使用。消费方不修改包内生成物。
- 共享渲染器与机器人平台复用角落分配。左上和左下均可作为首选或避让位置，保留活动实例的已分配角落。浏览器发布的元数据不得破坏签名资源包的既有清单契约。
- 声明 `script` 的效果以 `src/entries/<效果ID>.ts` 为帧内入口源码，构建时打包为 `dist/frames/<效果ID>.js` 随 npm 包交付，不手工修改。帧只接收直接父窗口的指针和暂停消息；输入过滤、隔离、凭据与网络边界由宿主负责。
- 帧内脚本文本受宿主准入约束，构建时逐条校验：不超过 32 KiB，不含 CR、其他控制字符和 `</script`，也不含 `<!--` 之后出现的 `<script`。宿主把脚本内联进帧文档并以 SHA-256 哈希限定可执行内容，这几种文本会让解析器改写脚本范围。
- 周界边饰以 `<效果ID>-{top,left,right,bottom}.png` 放在 `packs/decoration.seasonal/assets/`，单张小于 256 KiB，构建时登记为 `artworkFrameLayers`。四个边名是保留键，不计入双层插画和场景图层的判定；无 `illustration` 的效果同样可以带边饰，存在哪些边就挂载哪些边。`summer-pond` 的底边沿用原荷塘岸景，不提供 `-bottom.png`。挂载器与样式在 `src/perimeter.ts`、`src/perimeter.css`，经 `fuyao-decorations/perimeter` 供隔离帧宿主复用。
- 宿主把所有效果挂进同一个覆盖层容器，容器 `position: fixed` 且 `z-index` 高于宿主自身的最高层；图层和周界的顺序由模块在容器内安排，宿主不为单个效果调整层级。周界共用容器内唯一的 `.fuyao-perimeter-stage`（`z-index: 39`，紧贴图层 40 下方），周界容器在台内按层级取 1、2、3。层级为 season（`spring-blossoms`、`summer-pond`、`autumn-leaves`、`snowfall`）、solar（`solar-*`）、festival（其余）。同一容器里有节气或节日装饰正在显示时季节周界退居，节日显示时节气周界淡化；规则写在 `src/layer.css`，用 `:has(> …)` 匹配容器的直接子图层。周界与图层插画同享透明度，微动效只在允许动态时开启；减动时仅有动效的效果保留静态边饰，不挂载飘花和雪场。
- README 保持英文与简体中文两个入口。插画及技术参考来源写入 NOTICE。未经明确授权，保留项目内分发。
