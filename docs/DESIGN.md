# DESIGN · vocabulary v1.5
视觉层。这份文件不锁死长相，只锁原则、底线和变量纪律。改这里不需要升版本。

## 1 气质

安静、纸感、克制。像一本摊开的旧书，不像一个应用。
主色只出现在"可以点的重点"上；大面积留给纸色和留白。字重只用 400 和 500，不用粗黑。

## 2 字体分工

- 衬线（\`--font-serif\`）只用于三处：品牌名 \`vocabulary\`、词条单词、复习正面的单词。
- 其余一律无衬线（\`--font-sans\`）。
- 中文不追求字号层级，靠灰度和留白分层；一句话能说清的，不写两句。
- 例外：书架列表的书名用衬线（SPEC R-5.3）。复习流程的中文页标题用无衬线。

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

1. 可点区域不小于 44×44；视觉可以小，热区不能小。唯一例外：统计页 20×7 热力格是密集网格的快捷点选入口（单格约 10–13px），完整的 44×44 触控入口由详情行两侧「前一天 / 后一天」按钮承担（SPEC R-11.7）；不得移除这两个按钮。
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
- **外壳底色**：`body` 用 `background-color` + `--paper-texture`；`.pane` / `.overlay` 必须用 `background-color: var(--color-bg); background-image: var(--pane-bg-image); background-size: var(--pane-bg-size)`，且 `--pane-bg-image` 就是 `var(--paper-texture)` 整块铺满（**1.5.11 起不再在顶部安全区叠 `--color-statusbar` 纯色条**——WebView 透传（`viewport-fit=cover` + WebView ≥ 140）时电量栏后面和正文是同一张纸纹，纯色条会露出接缝；**不许改回纯 `background: var(--color-bg)`**，会弄丢纸纹）。`.review-screen` / `.review-footer` 用 `--paper-texture`。深色/素笺 `--paper-texture: none`，退化成整块 `--color-bg` 纯色，与原生侧主题色一致。
- **状态栏底色（安卓）**：Capacitor 9 的 `SystemBars` 插件在初始化和配置变化时都会执行 `DecorView.setBackgroundColor(主题 android:windowBackground)`，会覆盖 `MainActivity.applySystemBarStyle()`。所以 `AppTheme.NoActionBar` 的 `android:windowBackground` 必须指向 `@color/app_window_background`（`values/colors.xml` 浅色 `#DECFAF`、`values-night/colors.xml` 深色 `#141210`），**不许改回 `@color/ic_launcher_background`（品牌绿只留给启动页 `AppTheme.NoActionBarLaunch` 和桌面图标）**。`MainActivity` 的 `PAPER_LIGHT/PAPER_DARK` 改色时两处同步。
- **纸纹**：`--paper-texture` 指回反重力原版三层噪点的浏览器栅格版本（`public/paper/paper-fiber.png` 311 / `paper-grain.png` 260 / `paper-mottle.png` 373，2x 分辨率 PNG，源数据与 1.5.6 的三层 `feTurbulence` SVG 完全相同、只是预先算好像素），`--paper-texture-size` 保持 311/260/373px。**不许改回内联 `feTurbulence` SVG 滤镜**（安卓 WebView 在现场栅格化滤镜会拖卡抽屉），也**不许改成自己重画的噪声图**（观感会和原版不同，1.5.7 试过被否）。要改纸纹观感，改这三张 PNG 的像素生成（基于原 SVG 滤镜参数重新栅格化）。
- **抽屉拖动**：拖动全程不触发 React state（不调用 `setDragging`/`setPane`），直接写 `trackRef.current.style.transform` 和 `classList.add('track--dragging')`，松手再 `rAF` 里 `setPane` + 清内联 transform；`.track--dragging { transition: none }` 必须保留。
- **图标**：`src/Icons.jsx` 提供 `CloseIcon` / `BackIcon`（24 viewBox、1.6 描边、圆端）。所有弹窗关闭按钮用 `<CloseIcon />`，不得改回字符 `×`；复习页返回/关闭用 `BackIcon` / `<CloseIcon size={21} />`。操作类 SVG 描边 1.6～1.7，`＋` 与发送 2.0。
- **字重**：只用 400 / 500；等宽字体只用 `var(--font-mono)`。
- **圆角 / 阴影**：只用 `--radius-sm 10 / --radius 12 / --radius-card 16 / --radius-dialog 18 / --radius-pill`、`--shadow-float / --shadow-menu / --shadow-dialog / --focus-ring`。
- **触控**：`.drawer-search` 与 `.books__create input` 用 `min-height: var(--icon-hit)`（44px），不许为对齐视觉把它降到 38px。
- **只读禁区**：`android/`、`capacitor.config.json`、`src/updater.js`、版本号（package.json / build.gradle）与发布物料只读不改；不引入新依赖、外部字体或图片。
- **FSRS 四键与经典两键共用 `.review-choices` 2 列网格**：四键顺序固定 忘记 / 模糊 / 认识 / 简单（2×2），颜色只做文字语义区分（忘记 `--color-danger`、模糊 `--color-text-soft`、认识/简单 `--color-primary`）。

## 10 第二档审美统一（v1.5.8 起，后续改动必须保持）

- **主色只落在可点重点**：发送键、主操作按钮、激活的筛选图标、到期徽标。以下一律用次要灰度 `--color-text-soft`：词条行尾状态文字（生成中／未完成）、分组标题（`词条`）、对话页头部图标按钮、抽屉底部设置齿轮、筛选图标的非激活态。不要给非可点的状态词上主色，也不要用浅色底块做激活态（只用图标变主色）。
- **容器靠灰度分层**：容器以灰度分层为主：用户气泡、复习释义卡、复习范围列表用 `--color-surface`，并保留 1px `--color-card-border`（浅色表面与纸底灰度差极小）；不加更重的外框。
- **主操作按钮圆角**：复习起始页、自由复习、释义页「下一个／完成」等 ≥52px 的主/次按钮统一 `--radius-card`（16）。
- **卡片圆角**：模型卡、复习范围列表、复习释义卡、复习选择按钮统一 `--radius-card`（16）。
- **图标归属**：`Icons.jsx` 收共享图标：`CloseIcon` / `BackIcon` / `CopyIcon` / `EditIcon` / `MoreIcon`。行内操作图标尺寸 18（写在组件默认 `size` 上，不进 CSS）；「更多」统一为三个竖排圆点（唯一允许填充的图标），不要再写字符 `⋯`。`EditIcon` 为斜笔＋笔尾线＋一条墨线（改稿符号），用于 AI 回复下方的「改写词汇卡」，不得退回灯泡或方框铅笔（与「新建条目」重复）。
- **对话框标题只有一个**：弹窗不叠 eyebrow 小标题（不要"模型设置／选择模型"两层）。
- **按压态**：`.icon-btn` 按压底色 `--color-press`；菜单项与消息操作按钮的按压底色用 `--color-press`，不要用 `--color-surface`（会和菜单底色糊在一起）。
- **模型行「已选择」**：它是模型入口的当前值提示，按 §11 保留 `--color-primary`，不按状态标签处理。

## 11 设置页（v1.5.8 续：排版与视觉升级）

- **首页只放列表**：设置首页是单列分组卡片（`.group` + `.row`，行高 ≥52px），分组顺序调整为：**模型与口令／对话／复习／外观／数据**（低频且含危险清空的数据区收在底部）。首页不出现大段说明文字，不展开任何大输入框——输入框会吃掉页面滚动。
- **复习调度行与弹窗**：行尾显示当前调度 + `ChevronIcon`，弹窗使用 `.dialog.review-scheduler`，两个调度选项用卡片式单选（激活态 `--color-primary` 1.5px 边框 + `--color-primary-soft` 底），FSRS 时显示三档目标记忆率（等宽三列），全部只用 `tokens.css` 变量，自动适配浅色 / 深色 / 素笺。
- **头部**：居中标题 `设置` 用主色文字 `--color-text`（字重 500），右侧放 44×44 的 `CloseIcon`，左侧对称留空，与全局弹窗一致。
- **分组卡片**：`.group` 用 `--color-surface` + `1px --color-card-border` + `--shadow-card` + `--radius-card` + `overflow: hidden` 成块；行首放统一 18px 单色线性图标（`Icons.jsx`），卡片内分割线收进内容文字起点（`--row-inset`）；分区标题 `.section-title` 用 `--fs-section-title`（14px）、字重 500、次要灰度 `--color-text-soft`、字距 `--section-title-ls`、行高 `--section-title-lh`，与抽屉「词条」标签 `.records-bar__title` 同一层级。
- **模型行**：模型区是一行 `.row.model-row`（服务名 `--fs-md` 字重 500 + 型号 mono `--fs-xs` 次要灰度），右侧「已选择」+ `ChevronIcon` 主色 `--fs-xs`，整行可点；缺少 key 时提示行用克制的 `--color-danger`。访问口令是同一组的下一行。
- **提示词进弹窗**：首轮提示词、个人提示词在首页只占一行入口，行尾显示状态（默认／已自定义／未填写／已填写）+ `ChevronIcon`。点行打开 `.dialog.prompt-editor`。首页不再放 textarea。
- **可视化外观选择器**：`外观` 组采用四列迷你纸样卡片（跟随系统／浅色／深色／素笺），预览色块全部引用 `tokens.css` 的 `--swatch-*` 变量，选中项用 `--color-primary` 边框与 `--color-primary-soft` 底色提示，点击热区远大于 44×44。
- **危险操作区分**：数据组里「导出备份」用 `.row__main`（标题 + `.row__sub` 副行「上次导出 · 时间」）；「清空数据」图标与动作按钮使用克制的暖砖红 `--color-danger`（按压 `--color-danger-soft`），避免与普通动作混淆。
- **弹窗主按钮**：全局弹窗（模型选择器、提示词编辑、确认框等）的主确认按钮统一使用实底 `--color-primary` + `--color-on-primary` + `--radius-sm`，强化主次层级。
- **页脚**：`.settings-meta` 居中一行小字（版本 · 数据库版本 · 持久存储），不用 mono。
- **复习提醒行与弹窗**：行尾显示状态 + `ChevronIcon`；弹窗 `.dialog.review-reminder`，开关为 `role="switch"` 的胶囊滑块（关闭态轨道 `--color-switch-off`、圆点 `--color-switch-knob`，开启 `--color-primary` + `--color-on-primary` 圆点；视觉 46×28，外层补 44px 高触控热区），时间用预设按钮＋原生 `input[type=time]`，按钮沿用弹窗底部主次按钮。关闭态三主题均满足轨道对弹窗底 ≥3:1、圆点对轨道 ≥3:1。弹窗为“设置卡 + 状态卡 + 折叠帮助”；状态用点与文字双重表达，危险色只用于无法送达。
- **学习统计页**：全屏 `.stats-screen`（z-index 35，盖在设置页之上，返回回到设置）；四张 `.stats-card` 2×2；热力图固定 20 列×7 行，格子用 `aspect-ratio: 1`，颜色只引用 `--heat-0..4`（由 `--color-primary` 与 `--color-surface` 按主题 `--heat-mix-1..4` 动态混出，三套主题自动适配）；选中日 `is-selected` 用 1.5px 文本色描边、offset 0；热力图详情行两侧放 44×44 前一天/后一天按钮（`.stats-heat__step`）；未来 7 天预测 7 列柱状，柱高按当天最大值百分比，今天柱不透明、其余 `.72`，非零柱最小高度 `--sp-1`；禁止横向滚动。

## 12 色调（浅色贴合牛皮纸 · 深色保持稳定）

保留橄榄苔绿（H≈101°）与暖纸同色相的原则。浅色经过三轮回调：先「提亮降浊」被用户判为功能表面偏白、不贴纸底；随后两次「再深一点」，最终定版为**纸底与功能表面都深到贴近牛皮纸、表面只比纸底轻一个很浅的灰度差**（不更浅也不更黄）：

- **浅色（暖牛皮纸）**：纸底 `#ede6d8 → #e7deca → #e3d7bf → #decfaf`（H:41° S:42% L:78%，1.5.11 再深几档回到牛皮纸本色）；其余表面只比纸底浅一档——`--color-surface #dfd1b7`（L:80%）、`--color-surface-2 #e0d5c0`（L:82%）、`--color-press #d6c29a`（L:72%，按压更深一档）；主色 `--color-primary #44583b`、`--color-primary-soft #c6d4bf`、`--color-on-primary #f6f5f1`；正文 `#25201b`、次要 `#574b3e`、危险色 `#8d3b2f`。
- **深色（夜间书房）**：纸底、表面与橄榄苔绿主色维持原定值不变（`#141210` / `#211e1a` / `#26231e` / `#97ae7f` / `#2c3124` / `#131a10`），次要文字 `--color-text-soft` 为 `#a09a8f`（保证在 `--color-primary-soft` 上 ≥4.5:1）；补充 `--color-danger #d68378`、`--color-card-border`、`--color-switch-off #756a5b`、`--color-switch-knob #d8d2c6` 与统一阴影变量。
- **状态栏配色（三套外观 + 跟随系统都适配）**：`src/theme.js` 的 `applyTheme()` 每次切主题（含「跟随系统」监听 `prefers-color-scheme` 变化）都调原生插件 `ThemeBars.set({ color, lightIcons })`（`android/.../ThemeBarsPlugin.java`）：浅色 → `#decfaf`（与纸底同色）深图标、深色 → `#141210` 浅图标、素笺 → `#f2f1ed` 深图标、跟随系统按系统深浅解析为浅色/深色。`MainActivity.onResume/onConfigurationChanged` 会按插件记住的主题重新刷一遍，避免 Capacitor SystemBars 按系统 night 模式把状态栏刷回不对应的配色；插件还没被网页调用前，兜底用 `values/colors.xml` 与 `PAPER_LIGHT/PAPER_DARK`。
- **换纸底时要一起改**：`theme.js THEME_COLORS`、`index.html theme-color`、`manifest background_color/theme_color`、`capacitor.config.json backgroundColor`、安卓 `values/colors.xml app_window_background`、`MainActivity PAPER_LIGHT`、`tokens.css --swatch-light-*`。

## 13 第三套主题「素笺」（`data-theme='mist'`，暂定名）

在浅色（暖纸）与深色（夜读）之外，新增一套更接近现代纸质词典 / 钢笔书写的第三套审美方案，名称可在 `src/strings.js` 的 `themeMist` 一键调整：

- **配色**：哑光石纸底 `#f2f1ed`（零刺眼、去黄感）、清透浮纸卡 `#fbfbfa`、`--color-surface-2 #f5f5f2`、`--color-press #e6e5e0`、石青黑正文 `#1d232a`（14.0:1）、次要灰 `#5a636d`（5.4:1）、钢笔蓝黑主色 `#2c5170`（8.05:1）、浅蓝雾激活底 `#e2eaf0`、`--color-on-primary #f7f9fb`、危险色 `#a34144`（5.97:1）。
- **界面质感差异（不仅换色）**：关闭纸纹噪点（`--paper-texture: none`）让英文与音标更锐利；阅读行高微放至 `1.78`；输入框采用轻浮阴影（`--composer-shadow: var(--shadow-float)`）与极细边线；用户气泡、复习释义卡、选择卡采用柔和多层纸感阴影（`--shadow-card`）。
- **媒体查询保护**：`@media (prefers-color-scheme: dark)` 使用 `:root:not([data-theme='light']):not([data-theme='mist'])`，确保深色系统下选中「素笺」不会被暗色覆盖。

## 14 词条行与分区标题（v1.5.19）

- **词条行只显示单词**：每行一个 17px（`--fs-record-word`）衬线单词，单行省略；行高取 `--record-row-h`（52px），左右内边距 `--sp-2`，圆角 `--row-radius`。已解释的行不加任何标签、不显示释义预览；待解释在行尾显示「生成中」（呼吸），失败显示「未完成」，状态文字 12px 次要灰度、无底色无边框，同时该行单词降为次要灰度。行与行之间用 1px `--record-rule` 细线分隔（左右各缩 `--sp-2`），首行上方不画线。
- **按压与菜单态**：触摸/手写笔按下超过 120ms 才进按压态（`--color-press` 底 + `scale(--record-press-scale)`），移动超过 10px、滚动或松手即取消；鼠标按压即时反馈。菜单打开期间该行保持 `--color-press` 底（不缩放）标识所在行。
- **长按管理菜单**：不提供常驻「更多」按钮；长按 500ms、鼠标右键、键盘 ContextMenu／Shift+F10 打开同一个 `.record-row__menu`（`role="menu"`，菜单项 `role="menuitem"`，命中高度 `--icon-hit` 44px，最小宽 `--record-menu-min-w`）。菜单贴在行下方展开，`.content` 可视区下方放不下且上方空间更大时加 `.record-row__menu--up` 向上翻。删除项用 `--color-danger`，上方 1px `--color-line` 分隔，按压 `--color-danger-soft`，禁用 0.35 透明度。
- **分区标题统一**：设置页 `.section-title` 与抽屉 `.records-bar__title` 共用 `--fs-section-title`（14px）、字重 500、`--color-text-soft`、`--section-title-ls`、`--section-title-lh`；设置页标题上 24px（`--sp-6`）下 8px（`--sp-2`），首个子标题上 8px；只统一字体，不统一两处几何。
- **减少动画与无障碍**：`prefers-reduced-motion: reduce` 下 `--motion` 为 0、待解释呼吸与菜单出现动效关闭；行按钮带 `aria-haspopup="menu"`、`aria-expanded`，全列表只渲染一条 `.records__sr-only` 提示（`S.recordMenuHint`）由每行 `aria-describedby` 引用。
- **移到书籍弹窗（v1.6.0）**：`.dialog.move-book` 宽 `--dialog-max-w`、`gap: var(--sp-4)`；列表 `.move-book__list` 为 `--color-surface-2` + `1px --color-card-border` + `--radius`，最高 `min(48dvh, 20rem)` 内滚动；选项 `.move-book__option` 最小高 `--icon-hit`（44px），行间 `1px --color-line`，当前项文字与右端 16px `CheckIcon` 用 `--color-primary`，按压 `--color-press`，移动中禁用 0.55 透明度；失败提示 `.move-book__error` 用 `--color-danger` / `--fs-xs`。长按菜单项新增「移到书籍…」，仅当书架有书或词条已属于某本书时出现；菜单项顺序为 移到书籍… → 不认识 → 删除记录。

## 15 热区、字重与禁用态（v1.6.2）

- 视觉小于 44 的按钮用 `::after` 补足热区；相邻热区不得重叠。
- Markdown 内粗体与表头一律 500。
- 长时间停留的主按钮禁用态用 `--color-press` 底 + `--color-text-soft` 字，不用半透明主色。
- 短过渡用 `--motion` / `--motion-press`，不写死毫秒。
