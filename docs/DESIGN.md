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
- **外壳底色**：`body` 用 `background-color` + `--paper-texture`；`.pane` / `.overlay` 必须用 `background-color: var(--color-bg); background-image: var(--pane-bg-image); background-size: var(--pane-bg-size)`。`--pane-bg-image` 里包含安全区顶部的状态栏底色条（`--color-statusbar`，已不是绿条）和 `--paper-texture`，**不许改回纯 `background: var(--color-bg)`**（会弄丢安卓状态栏区域的统一点色）。`.review-screen` / `.review-footer` 用 `--paper-texture`。深色模式 `--paper-texture: none`。
- **状态栏底色（安卓）**：Capacitor 9 的 `SystemBars` 插件在初始化和配置变化时都会执行 `DecorView.setBackgroundColor(主题 android:windowBackground)`，会覆盖 `MainActivity.applySystemBarStyle()`。所以 `AppTheme.NoActionBar` 的 `android:windowBackground` 必须指向 `@color/app_window_background`（`values/colors.xml` 浅色 `#E3D2B4`、`values-night/colors.xml` 深色 `#141210`），**不许改回 `@color/ic_launcher_background`（品牌绿只留给启动页 `AppTheme.NoActionBarLaunch` 和桌面图标）**。`MainActivity` 的 `PAPER_LIGHT/PAPER_DARK` 改色时两处同步。
- **纸纹**：`--paper-texture` 指回反重力原版三层噪点的浏览器栅格版本（`public/paper/paper-fiber.png` 311 / `paper-grain.png` 260 / `paper-mottle.png` 373，2x 分辨率 PNG，源数据与 1.5.6 的三层 `feTurbulence` SVG 完全相同、只是预先算好像素），`--paper-texture-size` 保持 311/260/373px。**不许改回内联 `feTurbulence` SVG 滤镜**（安卓 WebView 在现场栅格化滤镜会拖卡抽屉），也**不许改成自己重画的噪声图**（观感会和原版不同，1.5.7 试过被否）。要改纸纹观感，改这三张 PNG 的像素生成（基于原 SVG 滤镜参数重新栅格化）。
- **抽屉拖动**：拖动全程不触发 React state（不调用 `setDragging`/`setPane`），直接写 `trackRef.current.style.transform` 和 `classList.add('track--dragging')`，松手再 `rAF` 里 `setPane` + 清内联 transform；`.track--dragging { transition: none }` 必须保留。
- **图标**：`src/Icons.jsx` 提供 `CloseIcon` / `BackIcon`（24 viewBox、1.6 描边、圆端）。所有弹窗关闭按钮用 `<CloseIcon />`，不得改回字符 `×`；复习页返回/关闭用 `BackIcon` / `<CloseIcon size={21} />`。操作类 SVG 描边 1.6～1.7，`＋` 与发送 2.0。
- **字重**：只用 400 / 500；等宽字体只用 `var(--font-mono)`。
- **圆角 / 阴影**：只用 `--radius-sm 10 / --radius 12 / --radius-card 16 / --radius-dialog 18 / --radius-pill`、`--shadow-float / --shadow-menu / --shadow-dialog / --focus-ring`。
- **触控**：`.drawer-search` 与 `.books__create input` 用 `min-height: var(--icon-hit)`（44px），不许为对齐视觉把它降到 38px。
- **只读禁区**：`android/`、`capacitor.config.json`、`src/updater.js`、版本号（package.json / build.gradle）与发布物料只读不改；不引入新依赖、外部字体或图片。

## 10 第二档审美统一（v1.5.8 起，后续改动必须保持）

- **主色只落在可点重点**：发送键、主操作按钮、激活的筛选图标、到期徽标。以下一律用次要灰度 `--color-text-soft`：列表状态标签（已解释／生成中／未完成）、分组标题（`词条`）、对话页头部图标按钮、抽屉底部设置齿轮、行内"更多"、筛选图标的非激活态。不要给非可点的状态词上主色，也不要用浅色底块做激活态（只用图标变主色）。
- **列表预览不重复状态词**：生成中／未完成的行，第二行预览写 `S.recordPreviewEmpty`（「还没有释义」），不再重复「未完成」。
- **容器靠灰度分层**：用户气泡、复习释义卡、复习范围列表不描外框，用 `--color-surface` 与纸底的灰度差成块；分割线只在容器内部（行与行之间、卡头与正文之间）。
- **主操作按钮圆角**：复习起始页、自由复习、释义页「下一个／完成」等 ≥52px 的主/次按钮统一 `--radius-card`（16）。
- **卡片圆角**：模型卡、复习范围列表、复习释义卡、复习选择按钮统一 `--radius-card`（16）。
- **图标归属**：`Icons.jsx` 收共享图标：`CloseIcon` / `BackIcon` / `CopyIcon` / `IdeaIcon` / `MoreIcon`。行内操作图标尺寸 18（写在组件默认 `size` 上，不进 CSS）；「更多」统一为三个竖排圆点（唯一允许填充的图标），不要再写字符 `⋯`。
- **对话框标题只有一个**：弹窗不叠 eyebrow 小标题（不要"模型设置／选择模型"两层）。
- **按压态**：`.icon-btn` 按压底色 `--color-press`；菜单项与消息操作按钮的按压底色用 `--color-press`，不要用 `--color-surface`（会和菜单底色糊在一起）。

## 11 设置页（v1.5.8 起，后续改动必须保持）

- **首页只放列表**：设置首页是单列分组卡片（`.group` + `.row`，行高 ≥52px），分组顺序固定：模型与口令／对话／数据／外观。首页不出现大段说明文字，不展开任何大输入框——输入框会吃掉页面滚动。
- **分组卡片**：`.group` 用 `--color-surface` + `--radius-card` + `overflow: hidden` 成块；分组内行与行之间用 `1px --color-line` 细线（`.group > * + *`），行本身不再带底线。分组标题 `.section-title` 用 `--fs-sm` 次要灰度，`padding: --sp-5 0 --sp-2`（首页第一组 `--sp-3`）。
- **模型行**：模型区是一行 `.row.model-row`（服务名 `--fs-md` + 型号 mono `--fs-xs` 次要灰度），右侧「已选择 ›」主色 `--fs-xs`，整行可点；不再用单独描边的 `.model-card`。访问口令是同一组的下一行。
- **提示词进弹窗**：首轮提示词、个人提示词在首页只占一行入口，行尾显示状态（默认／已自定义／未填写／已填写）。点行打开 `.dialog.prompt-editor`：标题、一句说明、占满剩余高度的 textarea（`resize: none`、内部滚动、`overscroll-behavior: contain`）、底部「恢复默认／清空」与「保存」。保存成功即关闭并刷新行尾状态；有改动关闭先问。首页不再放 textarea。
- **两行行的写法**：数据组里「导出备份」用 `.row__main`（标题 + `.row__sub` 副行「上次导出 · 时间」），右侧仍是文字动作按钮；不再为「上次导出」单独占一行。
- **主题胶囊热区**：`.opt-group button` 视觉 30px，用 `::after`（高 `--icon-hit`、垂直居中）把点击热区补到 44px。
- **页脚**：`.settings-meta` 居中一行小字（版本、数据库版本、持久存储），不用 mono，不加 opacity。

## 12 色调（v1.5.8 拍板，后续改动必须保持）

起因：弹窗与设置页功能区的奶油黄（`#ede0c6` / `#f4ead4`，饱和度 52%／59%）比纸底（`#e3d2b4`，46%）更黄更亮，贴在牛皮纸上像贴片；主色 `#3b594b` 是偏冷青绿（H≈155°），和暖纸不同色相。定版方向：**表面降饱和成羊皮纸象牙色（不比纸底更黄），主色换成与暖纸同色相的橄榄苔绿（H≈100°）**。

- **浅色表面**：`--color-surface #eae0cc`、`--color-surface-2 #f2ebdc`、`--color-press #d9caad`、`--color-outline #c8b695`。规则：功能表面的饱和度不得高于纸底；不要再往更黄的方向调（`#ede0c6` 那一档已否）。
- **浅色主色**：`--color-primary #4a5a3f`、`--color-primary-soft #d9dabd`（模型选择器激活块）、`--color-on-primary #f6f0e3`。
- **深色主色**：`--color-primary #97ae7f`、`--color-primary-soft #2c3124`、`--color-on-primary #131a10`；深色纸底与表面（`#141210` / `#211e1a` / `#26231e`）不变。
- **不变**：`--color-bg #e3d2b4`、`--color-text #29221b`、`--color-text-soft #5c5042`、`--color-line rgba(179,155,118,0.50)`、`--color-scrim rgba(38,28,16,0.30)`、`--color-statusbar #e3d2b4`（`theme.js` 的 `THEME_COLORS`、`index.html` theme-color、`manifest.webmanifest` 随纸底不变）。
- **只改 tokens**：所有颜色仍在 `src/tokens.css` 的浅色／`[data-theme='dark']`／`@media prefers-color-scheme: dark` 三处同步，组件里不写颜色字面量。
