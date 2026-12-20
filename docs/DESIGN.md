# DESIGN · vocabulary v1.5
视觉层。这份文件不锁死长相，只锁原则、底线和变量纪律。改这里不需要升版本。

## 1 气质

安静、纸感、克制。像一本摊开的旧书，不像一个应用。
主色只出现在"可以点的重点"上；大面积留给纸色和留白。字重只用 400 和 500，不用粗黑。

## 2 字体分工

- 衬线（\`--font-serif\`）只用于三处：品牌名 \`vocabulary\`、词条单词、复习正面的单词。
- 其余一律无衬线（\`--font-sans\`）。
- 中文不追求字号层级，靠灰度和留白分层；一句话能说清的，不写两句。

## 3 形态基线（v1.5 采用值）

| 位置 | 取值 |
| --- | --- |
| 抽屉宽度 | \`min(82vw, 400px)\` |
| 抽屉头部高 | 56px，左内边距 18px |
| 导航行高 | 40px，圆角 10px，图标 20px，图标与文字间距 12px |
| 列表行 | 上下内边距 9px，左右 10px，圆角 10px，单词 16px 衬线，预览 12.5px |
| 对话空态 | 一行 19px，居灰，垂直位置在中心偏上 |
| 输入条 | 圆角 24px 胶囊，内边距 5px |
| 发送键 | 36px 圆形；禁用时灰底灰字，不用半透明绿 |
| 回到底部 | 34px 圆形按钮，内容只有向下箭头 |
| 抽屉遮罩 | 浅色 \`rgba(0,0,0,.26)\`，深色 \`rgba(0,0,0,.4)\` |

## 4 图标规则

- 统一 24 的 viewBox，\`fill="none"\`，\`stroke="currentColor"\`，\`stroke-linecap/linejoin=round\`。
- 导航与头部用 1.6 描边；"＋"与发送用 2.0。
- 不填充，唯一例外是"更多"的三个圆点。
- 图标尺寸：导航 20，头部 21～24，行内 16～18。
- 不用第三方图标库，路径直接写在组件里（不新增依赖）。

## 5 底线（与审美无关，不许碰）

1. 可点区域不小于 44×44；视觉可以小，热区不能小。
2. 正文对比度不低于 4.5:1；次要文字不低于 3:1。
3. 不出现横向滚动。
4. AI 输出时不自动滚动，不抢用户的位置。
5. 动效不超过 240ms；循环动效只在生成中出现；系统开启"减少动画"时必须静止。
6. 暗色下全部内容可读；不用纯黑纯白。
7. 一屏内主色覆盖面积不超过一成。

## 6 变量纪律

- 组件样式里只能出现 \`var(--…)\`，不出现颜色字面量、不出现 px（描边 1px、1.5px 与 SVG 属性除外）。
- 需要新数值时，先加到 \`tokens.css\`，命名按用途不按外观（\`--nav-h\` 可以，\`--small-gray\` 不行）。
- 深色模式只覆盖变量，不写第二套组件样式。
- 同一个值被第二处引用时，必须提到 tokens。

## 7 v1.5 变量变更

新增：

\`\`\`
--drawer-header-h: 56px
--drawer-pad-x: 8px
--nav-h: 40px
--nav-radius: 10px
--row-radius: 10px
--fs-brand: 21px
--fs-nav: 15px
--fs-row-word: 16px
--fs-row-note: 12.5px
--fs-empty: 19px
--composer-radius: 24px
--send-size: 36px
--down-size: 34px
--scrim: rgba(0, 0, 0, 0.26)
--shadow-float: 0 2px 10px rgba(0, 0, 0, 0.08)
\`\`\`

替换：

\`\`\`
--drawer-w: min(80vw, 420px)  →  min(82vw, 400px)
\`\`\`

保持不变：\`--color-bg #efe7d3\`、\`--color-surface #f6f1e3\`、\`--color-text #2c2925\`、\`--color-text-soft #7a7267\`、\`--color-outline #dfd6c1\`、\`--color-primary #4a6b5d\`、\`--header-h 48px\`、\`--icon-hit 44px\`。

## 8 验收时的审美口径

只看三件事：留白够不够安静、层级是不是靠灰度而不是靠线框、主色是不是只落在该点的东西上。细节偏差不算问题，越改越花才是问题。
## 9 安卓外壳与第一档视觉统一（50002b5 起，后续改动必须保持）

- **颜色**：浅色为牛皮纸系；`--color-statusbar` 状态栏区域底色跟随主题（浅色 `#e3d2b4` 牛皮纸、深色 `#141210`），不再用品牌绿；`MainActivity` 状态栏图标随系统深浅切（浅底深图标），`theme.js` 的 `THEME_COLORS` 与 `index.html` 的 theme-color 要和 tokens 保持一致。改浅色/深色任意一套颜色时两处（`[data-theme='dark']` 与 `@media prefers-color-scheme`）同步。
- **外壳底色**：`body` 用 `background-color` + `--paper-texture`；`.pane` / `.overlay` 必须用 `background-color: var(--color-bg); background-image: var(--pane-bg-image); background-size: var(--pane-bg-size)`。`--pane-bg-image` 里包含安全区顶部的状态栏绿条和被 `--paper-texture` 铺底的渐变，**不许改回纯 `background: var(--color-bg)`**（会弄丢安卓状态栏绿条或把绿条染色）。`.review-screen` / `.review-footer` 用 `--paper-texture`。深色模式 `--paper-texture: none`。
- **纸纹**：`--paper-texture` 为三层内联 SVG 噪点（311/260/373 互质尺寸），颗粒浓淡只调三个 `feColorMatrix` 的 alpha 与颜色值（在 `tokens.css`）。
- **图标**：`src/Icons.jsx` 提供 `CloseIcon` / `BackIcon`（24 viewBox、1.6 描边、圆端）。所有弹窗关闭按钮用 `<CloseIcon />`，不得改回字符 `×`；复习页返回/关闭用 `BackIcon` / `<CloseIcon size={21} />`。操作类 SVG 描边 1.6～1.7，`＋` 与发送 2.0。
- **字重**：只用 400 / 500；等宽字体只用 `var(--font-mono)`。
- **圆角 / 阴影**：只用 `--radius-sm 10 / --radius 12 / --radius-card 16 / --radius-dialog 18 / --radius-pill`、`--shadow-float / --shadow-menu / --shadow-dialog / --focus-ring`。
- **触控**：`.drawer-search` 与 `.books__create input` 用 `min-height: var(--icon-hit)`（44px），不许为对齐视觉把它降到 38px。
- **只读禁区**：`android/`、`capacitor.config.json`、`src/updater.js`、版本号（package.json / build.gradle）与发布物料只读不改；不引入新依赖、外部字体或图片。
