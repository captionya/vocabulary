# AGENTS.md

给在本仓库工作的 AI 编程代理（Antigravity 等）看的交接文件。**动手前先把下面「必读」里的文档读完，它们都是硬约束。**

## 项目一句话

英语词汇 PWA：读纸质英文书时录入生词，AI 对话解释并按遗忘曲线复习。前端 Vite + Preact + JSDoc + IndexedDB；安卓壳用 Capacitor 9；模型代理在 `functions/api/chat.js`（Cloudflare Pages）。
当前基线：**v1.5.8 / versionCode 10**（`main` 最新 commit `3608604`）。开始前先 `git pull` 确认。

## 必读（按顺序）

1. `docs/RULES.md` — 契约层硬规则（12 条）
2. `docs/SPEC.md` — 行为规格（编号要求 R-x.x）
3. `docs/DESIGN.md` — 审美口径：§8 三问、§10 第二档审美统一、§11 设置页、§12 色调
4. `docs/CHECKLIST.md` — 验收清单
5. `docs/CHANGELOG.md` — 最上面几条，知道最近改了什么、为什么
6. `docs/APK-BUILD.md` — 仅当需要构建 / 发版 APK 时再读

## 改动边界（不要越线）

- **只改 `src/` 和 `docs/`**。`dist/`、`android/app/src/main/assets/public/` 是构建产物（已 gitignore），不要手改、不要提交。
- **数值只在 `src/tokens.css`**：颜色、字号、间距、圆角、动效变量都在这里定义，组件里不写颜色字面量和 px（SVG 尺寸除外）。`tokens.css` 的颜色有三处：浅色 `:root`、`:root[data-theme='dark']`、`@media (prefers-color-scheme: dark) :root:not([data-theme='light'])`，改色必须三处同步。
- **已拍板的色调不得回退**（DESIGN §12）：浅色纸底 `#e3d2b4`、`--color-surface #eae0cc`、`--color-surface-2 #f2ebdc`、`--color-press #d9caad`、`--color-outline #c8b695`、`--color-primary #4a5a3f`、`--color-primary-soft #d9dabd`、`--color-on-primary #f6f0e3`；深色 `--color-primary #97ae7f`、`--color-primary-soft #2c3124`、`--color-on-primary #131a10`。不要再把功能表面调得比纸底更黄，也不要把主色改回青绿 / 薄荷绿。
- **界面文案只在 `src/strings.js`**；共享图标在 `src/Icons.jsx`（常用 `CloseIcon` / `BackIcon` / `CopyIcon` / `IdeaIcon` / `MoreIcon`）。
- **不动**：数据库结构与版本（仍为 v2）、`src/ai.js`、`src/storage.js`、`src/review.js`、`functions/api/chat.js` 的行为；不引入新的运行时依赖、外部字体或图片。
- **不碰敏感文件**：不读、不改、不粘贴 `android/keystore.properties`、任何 `*.jks` / `*.keystore`、任何密钥；仓库和 commit 里不出现密钥。
- **不发版**：不升 `package.json` / `android/app/build.gradle` 的版本号，不覆盖 `public/apk/` 里的 `vocabulary.apk` 与 `latest.json`（发版另行处理）。

## 改完怎么自查

- 构建：`npm run build`（本地预览不设 `VITE_PROXY_URL` 即可；打 APK 才需要 `VITE_PROXY_URL="https://vocabulary-a97.pages.dev/api/chat"`）。
- 视觉改动：用 390×844 视口，**浅色 + 深色**逐屏截图核对（可 headless Edge + CDP；另测 360×740 窄屏）；改到设置页 / 弹窗时对照 `docs/CHECKLIST.md` 对应项。
- 行为 / 审美有新规则：写进 `docs/SPEC.md`（加编号）或 `docs/DESIGN.md`（审美口径）；只改形态 / 颜色 / 文案的，不动 SPEC。
- `docs/CHANGELOG.md` 顶部按现有格式补一条：`碰的层` / `改了什么` / `为什么` / `基线`。
- 全部改完只做一个 commit，**不要 push**。

## 构建环境备注（只有要打包 APK 时才用）

- 安卓同步用 `npm run sync:android`（不要裸跑 `npx cap sync android`，会把网站托管用的 `dist/apk/*.apk` 打进 APK，每版白涨约 1.25MB），它需要 **Node ≥ 24**（本机 `/usr/local/bin/node` 是 v26；终端默认 PATH 可能先命中 v22，构建前 `PATH="/usr/local/bin:$PATH"`）。
- 按 `docs/APK-BUILD.md` 设置 `ANDROID_HOME="$HOME/Library/Android/sdk"`、`JAVA_HOME="/Applications/Android Studio.app/Contents/JBR/Contents/Home"`，然后 `cd android && ./gradlew assembleRelease`。