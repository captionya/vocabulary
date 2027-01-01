# CHANGELOG

新增安卓外壳（Capacitor 9），未改数据库结构、复习逻辑、代理逻辑。

每次改动一行：动了哪层、为什么、碰没碰契约。倒序。

词条栏重做（去“全部”文字、右侧筛选菜单）、书内边距与纵向对齐、F 方案精雕图标、深色配色 2、删书清理筛选、小屏菜单限高；未碰数据库结构、复习逻辑、ai.js、functions/。

视觉层修复，未碰契约，数据库仍为 v2。

## v1.6.3（已发版，versionCode 25）· 复习提醒可靠性、状态反馈与全站一致性

**碰的层**：交互与提醒逻辑（`src/reminder.js`、`src/ReminderSettings.jsx`、`src/App.jsx`、`src/strings.js`）＋视觉（`src/settings.css`、`src/tokens.css`、`src/backup.css`、`src/review.css`、`src/books.css`、`src/chat.css`）＋原生（`android/app/src/main/res/drawable/ic_stat_vocab.xml`、`capacitor.config.json`，单独提交）＋文档（`docs/SPEC.md`、`docs/DESIGN.md`、`docs/CHANGELOG.md`）；未碰数据库（仍为 v2）、复习算法与统计口径、`src/ai.js`、`functions/`、发布物料（发版时只升 `package.json` 版本号）
**改了什么**：
- 修复：逾期词在当天提醒时刻过后不再漏排——排程计划按 `getUpcomingDueCounts(30)` 每天累计，当天累计有到期或逾期词就排，未来 30 天每天最多一条；打开的当天不再取消延迟中的当天提醒（先排新计划，再清理不在计划里的旧通知，保存设置除外）；通知 id 按日期固定为 `7300 + epochDay % 64`，改时间或跨天重排不会叠出旧通知。
- 改进：同步按「设置 → 权限 → 渠道 → 准时授权 → 计划 → 排程 → 清理 → 复核」执行，排程失败保留旧提醒；复核已排条数时只计未来时刻（安卓插件会把已触发或已取消但仍在通知栏的记录也留在 `getPending` 里），并兼容插件把日期序列化成 `Date.toString()` 的字符串；未获准时闹钟授权时降级为非精确提醒并告知，系统授权页只由弹窗里的「允许准时提醒」按钮打开；排程结果（`off / ok / ok_inexact / no_due / no_permission / channel_blocked / error`）通过 `onReminderStatus` 推给界面，行尾显示实际生效状态或原因。
- 界面：提醒弹窗改为「设置卡 + 状态卡 + 折叠帮助」；时间提供 08:00 / 12:30 / 20:00 / 22:00 预设与原生时间输入；新增发送测试通知（60 秒冷却）与「收不到提醒？」四步排查；`tokens.css` 新增 `--reminder-status-dot`、`--radius-xs`；统一弹窗主按钮禁用态、复习主按钮按压反馈、未选勾选圈对比度、对话链接热区与 Markdown 内圆角；点通知打开复习时把书籍筛选清回全部词书。
- 原生：新增通知小图标 `ic_stat_vocab.xml`，`capacitor.config.json` 增加 `plugins.LocalNotifications` 的 `smallIcon` / `iconColor`。
**为什么**：逾期词只计入当天，提醒时刻一过就排不出任何通知；延迟中的当天提醒会被回前台的同步取消；排程结果全部静默，无法分辨没排上还是没收到；顺带修正审查发现的禁用态与对比度问题。
**基线**：v1.6.2 / versionCode 24（main `7d026a2`）；发版升版本 `3c20aa3`、release `54aa27a`（versionCode 25，APK 约 1.62 MB）。

## v1.6.2（已发版，versionCode 24）· 热区、一致性与书架多选释放

**碰的层**：视觉（`src/tokens.css`、`src/pronounce.css`、`src/books.css`、`src/records.css`、`src/review.css`、`src/chat.css`、`src/app.css`、`src/settings.css`）＋交互（`src/App.jsx`、`src/Review.jsx`、`src/Chat.jsx`、`src/Books.jsx`、新增 `src/ReleaseWordsDialog.jsx`、`src/strings.js`）＋数据层新增函数（`src/storage.js` 的 `releaseEntries`，未改表结构与库版本）＋文档（`docs/DESIGN.md`、`docs/SPEC.md`、`docs/CHECKLIST.md`、`docs/CHANGELOG.md`）；未碰数据库版本与结构（仍为 v2）、复习算法、`src/ai.js`、`functions/`、`android/`
**改了什么**：
- 补足朗读键、书架「释放」「删除」、筛选菜单项、书架入口、「不认识」、更换模型与更新条按钮的 44px 热区并消除相邻重叠；筛选菜单行高 40→44，`App.jsx` 同步为 44 与 220。
- Markdown 内 `strong`／`b`／`th`／`h5`／`h6` 改 500；复习页中文标题改无衬线；主按钮禁用态改灰底灰字（`--color-press` 底 + `--color-text-soft` 字，去掉半透明主色）；新增 `--motion-press`，减少动画下停止按压过渡与回到底部的平滑滚动。
- 书架「释放」支持多选词：列出该书词条（默认不选，每行右侧常驻空心圆、选中才填主色并显示勾，超过 8 个词可搜索，可全选／取消全选，只作用于当前可见的词），确认一次后把所选词移回未分类，书籍保留，复习进度、对话与出处不变；`storage.js` 新增 `releaseEntries`，数据库仍为 v2。整本释放 = 全选后释放；删除书籍维持原有双重确认。弹窗标题缩短为「释放《书名》」并均衡换行。
- 复习范围页：0 个词的书不可选（禁用、名称转灰、不画圆圈）；「全部对话」为 0 时底部按钮改提示「所选范围里还没有可复习的词。」，不再误写「先选一个范围」。
- 文档：`DESIGN.md` §2 记入书架书名衬线例外与复习中文页标题无衬线、§10 容器边框口径改为以代码为准、新增 §15；`SPEC.md` R-5.5 与 `CHECKLIST.md` 第二步验收项同步。
**为什么**：代码层审查发现热区、字重、禁用态与动效和 DESIGN 底线不一致；书架释放此前只能整本释放，无法只挑几个词移出。
**基线**：APK 1,611,681 字节（约 1.6MB）；sha256 `b0daf2cdaa3406d717ce671692d2f43cc418cd2d1783c024e9e33de0b6a9511e`；versionCode 24 / versionName 1.6.2；云端 Release APK 校验通过，线上 latest.json 与下载 APK 的 sha256 一致；GitHub Release `v1.6.2-vc24` 已创建。

## v1.6.1（已发版，versionCode 23）· 「改写词汇卡」图标定稿

**碰的层**：视觉图标（`src/Icons.jsx`）＋文档（`docs/DESIGN.md`、`docs/CHANGELOG.md`）；未碰数据库（仍为 v2）、交互、复习逻辑、`src/ai.js`、`functions/`、`android/`、`public/apk/`
**改了什么**：`EditIcon` 由羽毛笔换成「斜笔＋笔尾线＋一条墨线」的改稿符号；按钮、无障碍标签与文案不变。
**为什么**：18px 实际尺寸下羽毛笔更接近叶片，辨识度不如改稿符号；斜笔＋墨线与方框铅笔（新建条目）区分明确，也更贴近「改写词汇卡」。
**基线**：APK 1,610,525 字节（约 1.6MB）；sha256 `51e7e6090a138d819c37edac386c4cd3057edff995d13ea071731f8e9d24496b`；versionCode 23 / versionName 1.6.1；线上 latest.json 与下载 APK 的 sha256 一致。

## v1.6.0（已发版，versionCode 22）· 词条移入书籍与「改写词汇卡」

**碰的层**：交互（`src/Records.jsx`、`src/App.jsx`、`src/records.css`、`src/strings.js`）＋视觉图标（`src/Icons.jsx`、`src/Chat.jsx`）＋文档（`docs/SPEC.md`、`docs/DESIGN.md`、`docs/CHECKLIST.md`、`docs/CHANGELOG.md`）；未碰数据库（仍为 v2）、复习逻辑、`src/ai.js`、`functions/`、`android/`、`public/apk/`
**改了什么**：
- 词条长按菜单新增「移到书籍…」：弹窗列出「未分类」与全部书籍，当前项主色＋勾；点其他项立即移动并提示去向，当前列表与到期数量立即刷新；从书内移出或换书后该行从当前书内列表消失。移动只改 `entry.bookId`（`putEntry(..., { touch: false })`），不改 `updatedAt`、词条内容、复习进度、对话与出处。删除旧的「移出书籍」菜单项与 `bookMoveOut` 文案。
- 「改写词汇卡」：AI 首条回复下的编辑按钮图标由灯泡 `IdeaIcon` 换成羽毛笔 `EditIcon`（带羽纹细节，与新建条目的方框铅笔区分）；按钮辅助文案「编辑背面」改为「改写词汇卡」，保存失败、覆盖询问等文案中的「背面」统一为「词汇卡」。
- 文档同步：SPEC R-2.7／R-3.6／R-5.6，DESIGN §10／§14，CHECKLIST 对应条目。
**为什么**：此前只有书内「移出书籍」，没有把已有词条放进或换到另一本书的入口；灯泡图标不贴合「改写词汇卡」，方框铅笔又和新建条目重复；「背面」叫法与日常称呼不统一。
**基线**：APK 1,610,569 字节（约 1.6MB）；sha256 `af91fc45e91886a6920154ad13214f103a6008364d38d066fac05141dc12a955`；versionCode 22 / versionName 1.6.0；线上 latest.json 与下载 APK 的 sha256 一致。

## v1.5.19（已发版，versionCode 21）· 词条列表精简与分区标题统一

**碰的层**：视觉与交互（`src/tokens.css`、`src/settings.css`、`src/records.css`、`src/drawer.css`、`src/Records.jsx`、`src/App.jsx`、`src/strings.js`）＋文档（`docs/SPEC.md`、`docs/DESIGN.md`、`docs/CHECKLIST.md`、`docs/CHANGELOG.md`）；未碰数据库（仍为 v2）、复习算法与统计口径、`src/ai.js`、`functions/`、`android/`、版本号与发布物料
**改了什么**：
- 词条行去掉释义预览、「已解释」标签与行尾三点按钮：每行只显示 17px 衬线单词（`--fs-record-word`），行高 52px（`--record-row-h`），行间 1px `--record-rule` 细线；待解释／失败只在行尾显示「生成中」／「未完成」并降低单词灰度。
- 行内管理菜单改为长按（500ms）／右键／键盘菜单键打开：`.record-row__menu` 挂在行内向下展开、贴底自动上翻；菜单项 44px 热区；`role="menu"`／`menuitem`、Escape 与点外关闭、焦点回到行按钮；`Records` 新增 `open` prop，抽屉关闭时清掉菜单与计时器。
- 分区标题统一：设置页 `.section-title` 与抽屉 `.records-bar__title` 均为 `--fs-section-title`（14px）／500／次要灰度；设置页标题上间距 20→24px。
- 清理：删除 `preview()`、`recordExplained`、`recordPreviewEmpty`、`--row-more`、无引用的 `.drawer-sec`。
**为什么**：词条列表两行＋预览＋「已解释」＋三点按钮信息过载，目录感不足；分区标题在设置页与抽屉两处字号／字重不一致。
**基线**：APK 1,610,073 字节（约 1.6MB）；sha256 `b0f23b7bfc6dddb941e794ef6b94a1b579fe76fa8c8db91d1f83ddfe761b0cd8`；versionCode 21 / versionName 1.5.19；云端 Release APK 校验通过，线上 latest.json 与下载 APK 的 sha256 一致；unzip 无 `assets/public/apk`；390×844 与 360×740 浅色 / 深色 / 素笺三主题截图核对通过；GitHub Release `v1.5.19-vc21` 已创建。

## v1.5.18（已发版，versionCode 20）· 美术打磨：开关状态、弹窗间距、热力色阶与设置页细节

**碰的层**：视觉（`src/tokens.css`、`src/settings.css`、`src/stats.css`、`src/backup.css`、`src/Settings.jsx`、`src/Stats.jsx`、`src/strings.js`）＋文档（`docs/DESIGN.md`、`docs/SPEC.md`、`docs/CHANGELOG.md`）；未碰数据库（仍为 v2）、复习/统计/提醒逻辑、`ai.js`、`functions/`、`android/`
**改了什么**：
- 复习提醒开关：关闭态新增高对比 `--color-switch-off` / `--color-switch-knob`（三主题圆点对轨道、轨道对弹窗底均 ≥3:1），补 44px 触控热区；未选复习调度单选圈复用同一轨道色。
- 调度/提醒弹窗：统一 `gap: var(--sp-4)`、基础 `.dialog` 内边距改用间距 token；选中态由 1px→1.5px 边框改为 1px 边框 + 0.5px inset 阴影，消除点选位移；提醒 hint 与上一行归组。
- 学习统计：热力色阶改由 `--color-primary` 与 `--color-surface` 按主题 `--heat-mix-1..4` 混出，三主题五档均可分辨；选中环 offset 收至 0；详情行两侧新增 44×44 前一天/后一天按钮（R-11.7）；非零预测柱最小高度 `--sp-1`，全零时显示空态文案；标签字号 `--fs-stats-micro` 10→11px。
- 设置页：浅色卡片边框/阴影略加强；行尾动作按钮改为主文字色 500 字重；带动作按钮的行统一 52px；外观色卡圆角收进 token。
- 深色 `--color-text-soft` 调为 `#a09a8f`，选中调度卡说明文字对比度 ≥4.5:1；模型行「已选择」按 DESIGN §11 保留主色并补充说明。
**为什么**：Sonnet 美术评审第一轮（无截图/代码层）定位出开关状态不可读、热力色阶断层、弹窗节奏不统一、设置页按钮与信息文字层级混淆等细节，按三主题统一修正。
**基线**：APK 1,608,121 字节（约 1.6MB）；sha256 `73ed57212c790c6b214dbdbb619a1a3e40fd2679f0f783ed7acf6fa4409bcf18`；versionCode 20 / versionName 1.5.18；云端 Release APK 校验通过，线上 latest.json 与下载 APK 的 sha256 一致。

## v1.5.17（已发版，versionCode 19）· 云端自动发版（GitHub Actions `Release APK`）

**碰的层**：CI / 发版流程（新增 `.github/workflows/release-apk.yml`；改 `docs/APK-BUILD.md`、`docs/CHANGELOG.md`）；未碰 `src/`、`android/` 源码、数据库（仍为 v2）
**改了什么**：
- 新增 `Release APK` workflow：`push` 到 `main` 且 `package.json` 的 `version` 与 `public/apk/latest.json` 的 `versionName` 不同时自动发版；`workflow_dispatch` 可手动触发并填 `notes`。
- 云端步骤：Node 24 + JDK 21 + Android SDK（`platforms;android-37.0`、`build-tools;36.0.0`、`platform-tools`）→ `npm ci` → `vite build`（`VITE_PROXY_URL` 指向线上代理）→ `npm run sync:android` → `./gradlew assembleRelease`。签名材料从仓库 Actions Secrets（`KEYSTORE_BASE64` / `KEYSTORE_PASSWORD` / `KEY_ALIAS` / `KEY_PASSWORD`）在运行时还原到 `$RUNNER_TEMP`，不进提交、不回显。
- 校验通过才发布：APK 存在、无 `assets/public/apk`、`apksigner verify` 通过 → 重算 sha256 → 覆盖 `public/apk/vocabulary.apk`、更新 `latest.json`（`versionCode` = 上一版 +1，`versionName` 取 `package.json`）→ 回写 `android/app/build.gradle` 默认版本号 → 提交推回 `main` → 建 GitHub Release（附件为 APK）→ 轮询线上 `latest.json` 确认 Cloudflare Pages 部署生效。失败则不发版、不动 `latest.json`。
- 约定：发版只在 Actions 做；本地只开发 + push，回电脑先 `git pull --rebase`。
**为什么**：手机上也能发版（改 `package.json` 版本号提交到 `main`，或在 Actions 手动 Run workflow），不再依赖 Mac 本地 SDK 与 keystore 文件。
**基线**：APK 1,607,577 字节（约 1.6MB）；sha256 `0dc391e3be437cc35f7d8d013860e6670b1039b6e183b258f72bb01f57e2c970`；versionCode 19 / versionName 1.5.17；apksigner 校验通过且签名证书 SHA-256 与 v1.5.16 一致（`b5e9eeaa…69c7`，可覆盖安装）；unzip 无 `assets/public/apk`；线上 `latest.json` 与下载 APK 的 sha256 核对一致；GitHub Release `v1.5.17-vc19` 已创建

## v1.5.16（已发版，versionCode 18）· 学习统计（热力图 + 连续天数 + 未来 7 天到期）＋ 复习提醒

**碰的层**：前端（新增 `src/schedule.js`、`src/stats.js`、`src/Stats.jsx`、`src/stats.css`、`src/reminder.js`、`src/ReminderSettings.jsx`；改 `src/storage.js`、`src/ReviewSettings.jsx`、`src/App.jsx`、`src/strings.js`、`src/Icons.jsx`、`src/tokens.css`、`src/settings.css`）＋依赖（`package.json` / `package-lock.json` 新增 `@capacitor/local-notifications@9.0.1`）＋安卓壳（Capacitor 同步自动接入本地通知插件）＋文档（`docs/SPEC.md`、`docs/DESIGN.md`、`docs/RULES.md`、`docs/CHANGELOG.md`）＋发版（`android/app/build.gradle`、`public/apk/vocabulary.apk`、`public/apk/latest.json`）；数据库版本仍为 2
**改了什么**：
- 设置页「复习」分组新增「学习统计」：全屏统计页（四张概览卡 + 20 周热力图 + 未来 7 天到期预测），入口只在设置页，不动抽屉。
- 设置页「复习」分组新增「复习提醒」：安卓安装包可开关并选择提醒时间（默认 20:00），仅在有到期词的日期发当天一次本地通知，未来 14 天预排，点通知直接进复习页；网页版仅说明。
- 新增依赖 `@capacitor/local-notifications@9.0.1`；版本 1.5.16 / versionCode 18，APK 重新打包发布。
**为什么**：给复习提供可视化反馈和到期预测，并在当天有词到期时提醒一次，降低漏复习。
**基线**：APK 1,607,577 字节（约 1.6MB）；sha256 `a6a2418926541b00cd28389a0d78666699a3df03fb994c814461f188bf50b703`；aapt2 显示 versionCode 18 / versionName 1.5.16，含 POST_NOTIFICATIONS 与 RECEIVE_BOOT_COMPLETED 权限；apksigner 校验通过；unzip 无 assets/public/apk；390×844 与 360×740 浅色 / 深色 / 素笺三主题截图核对通过；线上 latest.json 与下载 APK 的 sha256 核对一致

## v1.5.15（已发版，versionCode 17）· FSRS 双轨复习调度（经典阶梯 / FSRS 四键 + 目标记忆率）

**碰的层**：前端调度与界面（新增 `src/fsrs.js`、`src/ReviewSettings.jsx`；改 `src/Review.jsx`、`src/Records.jsx`、`src/review.js`、`src/storage.js`、`src/Settings.jsx`、`src/strings.js`、`src/Icons.jsx`、`src/tokens.css`、`src/settings.css`、`src/review.css`）＋依赖（`package.json` / `package-lock.json` 新增 `ts-fsrs@5.4.2`）＋文档（`docs/SPEC.md`、`docs/DESIGN.md`、`docs/RULES.md`、`docs/CHANGELOG.md`）＋发版（`android/app/build.gradle`、`public/apk/vocabulary.apk`、`public/apk/latest.json`）；数据库版本仍为 2
**改了什么**：
- 新增「复习调度」设置：只有经典阶梯（默认）与 FSRS 两种可选；FSRS 支持忘记 / 模糊 / 认识 / 简单四键与目标记忆率 85% / 90% / 95%（默认 90%）。
- FSRS 状态存 `entry.fsrs`，到期日走 `entry.fsrs.due`；经典 `entry.review` 完全不动，两条轨道独立可来回切换，旧词首次 FSRS 评分时惰性初始化。
- 版本 1.5.15 / versionCode 17，APK 重新打包发布。
**为什么**：让复习调度可选 FSRS，以记忆稳定度和目标记忆率安排复习，同时完整保留原来的经典阶梯。
**基线**：APK 1,573,967 字节（约 1.5MB）；sha256 `8d7792913e9b70b104544cc18a1267b654b1dc96580871b90606a19229563ce4`；aapt2 显示 versionCode 17 / versionName 1.5.15；apksigner 校验通过；unzip 无 assets/public/apk；390×844 与 360×740 浅色 / 深色 / 素笺三主题截图核对通过；线上 latest.json 与下载 APK 的 sha256 核对一致

## v1.5.14（已发版，versionCode 16）· 音标显示 + 点按朗读

**碰的层**：安卓本地插件（新增 `SpeakPlugin`、`MainActivity` 注册、`AndroidManifest` 的 TTS `<queries>`）＋前端（新增 `src/phonetic.js`、`src/speech.js`、`src/Pronounce.jsx`、`src/pronounce.css`；改 `src/entries.js`、`src/Review.jsx`、`src/Chat.jsx`、`src/Icons.jsx`、`src/tokens.css`、`src/storage.js` 注释、`src/review.css`、`src/chat.css`、`docs/SPEC.md`）＋发版（`package.json`、`android/app/build.gradle`、`public/apk/vocabulary.apk`、`public/apk/latest.json`）；未碰数据库结构、复习逻辑、`ai.js`、`functions/`、主题色
**改了什么**：
- 已解释词条自动向 dictionaryapi.dev 查音标并缓存到 `entry.phonetic`（不阻塞生成/复习，失败静默），复习正面、复习释义页和词条对话首条消息下显示「音标 + 朗读按钮」。
- 朗读走独立模块 `src/speech.js`：安卓端调用自写本地插件 `Speak`（系统 TextToSpeech，QUEUE_FLUSH，缺英文语音时退回 en-US），网页端用 `speechSynthesis`；失败在按钮下方短暂提示。
- 没有新增 npm 依赖；数据库版本仍为 2。版本 1.5.14 / versionCode 16，APK 重新打包发布。
**为什么**：发音是当前最缺的能力；先用「音标 + 点按朗读」最低成本补上。
**基线**：APK 1,565,155 字节（约 1.5MB）；sha256 `62a59a30f84b29d3fb268ab50a56960737ebe90a3f50d4ce74b75e45bfc71b95`；aapt2 显示 versionCode 16 / versionName 1.5.14；apksigner 校验通过；unzip 无 assets/public/apk；390×844 浅色 / 深色 / 素笺三主题截图核对通过；线上 latest.json 与下载 APK 的 sha256 核对一致

## v1.5.13（已发版，versionCode 15）· 修复 APK 把上一版安装包打进自己（12MB → 约 1.3MB）

**碰的层**：构建脚本与文档（新增 `scripts/sync-android.mjs`、`package.json` 增加 `sync:android`、`docs/APK-BUILD.md`、`AGENTS.md`）；未碰网页业务代码、数据库结构、复习逻辑、`ai.js`、`functions/`、主题色
**改了什么**：
- 根因：`public/apk/vocabulary.apk` 是给网站托管、供应用内更新下载的安装包；`vite build` 会把它随 `public/` 拷进 `dist/apk/`，而 `npx cap sync android` 又把整个 `dist/` 拷进 `android/app/src/main/assets/public/`，于是每一版 APK 都背着一份上一版 APK（上一版里又套着上上版），体积每发一版涨约 1.25MB：1.5.2 约 1.26MB → 1.5.6 4.10MB → 1.5.9 8.82MB → 1.5.12 12.58MB。
- 新增 `scripts/sync-android.mjs`：`cap sync` 后删除 `android/app/src/main/assets/public/apk/`；`package.json` 增加 `npm run sync:android = cap sync android && node scripts/sync-android.mjs`；`docs/APK-BUILD.md` 与 `AGENTS.md` 改为必须走 `npm run sync:android` 并写明原因。
- 版本 1.5.13 / versionCode 15，APK 重新打包发布（不再内嵌 `assets/public/apk/`，体积回到约 1.3MB）。
**为什么**：用户问 APK 为什么从最初 1M 涨到 12M。
**基线**：`unzip -l` 确认新 APK 没有 `assets/public/apk/` 条目、顶层最大项为 `classes.dex`；`aapt2` 显示 versionCode 15 / versionName 1.5.13，签名校验通过，线上 sha256 核对一致。

## v1.5.12（已发版，versionCode 14）· 词条栏右侧「≡」按书筛选菜单重做

**碰的层**：视觉（`src/records.css` `.records-bar__menu*`、`src/Icons.jsx` 新增 `CheckIcon`、`src/App.jsx` 筛选菜单结构与限高计算）；未碰数据库结构、复习逻辑、`ai.js`、`functions/`、主题色
**改了什么**：
- 菜单收窄到 `min-width: 164px / max-width: min(236px, calc(100vw - 32px))`，`padding: var(--sp-1)`，底色 `--color-surface-2`，紧贴「≡」按钮下方 2px 右对齐；菜单项高 `44 → 40px`、`--radius-sm` 圆角、右侧预留勾选位、超长书名省略号。
- 选中项（当前筛选）改为 `--color-primary-soft` 底 + `--color-primary` 字 + 右侧 `CheckIcon` 勾，不再是一整块空荡的绿色长条；「打开书架」前加细分隔线并配 `NavShelfIcon`（`NavShelfIcon` 支持 `size`，菜单里 18px）。
- 「≡」按钮展开时（`aria-expanded='true'`）给 `--color-press` 按压底；已有书筛选时仍保持主色高亮。
- 列表限高按整项 40px 计算（`rows = clamp(3..5)`，`menuMaxH = rows * 40`），滚动时只露整项 + 底部 16px 渐隐遮罩。
- 版本 1.5.12 / versionCode 14，APK 重新打包发布。
**为什么**：用户指出「词条」右边三条杠点开的筛选小弹窗同样没优化、很丑很奇怪。
**基线**：headless Edge 390×844 浅色/深色/素笺核对菜单展开、选中书目后重开（勾选态 + 筛选结果 1 条）、9 本书滚动渐隐；Gradle `assembleRelease` 编译通过并验证 APK 版本、签名与 sha256。

## v1.5.11（已发版，versionCode 13）· 浅色再深几档、电量栏与纸底同料无缝、抽屉词条「⋯」弹出菜单重做

**碰的层**：视觉（`src/tokens.css` 浅色块与 `--pane-bg-image`、`src/theme.js`、`index.html`、`public/manifest.webmanifest`、`capacitor.config.json`、安卓 `values/colors.xml` / `MainActivity`）＋交互样式（`src/records.css`、`src/Records.jsx` 词条行菜单定位与翻转）＋文档（DESIGN §9/§12）；未碰数据库结构、复习逻辑、`ai.js` 请求逻辑、`functions/`
**改了什么**：
- 浅色再深几档：纸底 `#e3d7bf → #decfaf`（L:82%→78%，H41 S42），其它表面只比纸底浅一档——`--color-surface #e4dbc8 → #dfd1b7`（L:80%）、`--color-surface-2 #e6dfd1 → #e0d5c0`（L:82%）、`--color-press #d9c8a6 → #d6c29a`（L:72%）、`--color-primary-soft #d5dccd → #c6d4bf`；次要文字 `#61564a → #574b3e`、危险色 `#964336 → #8d3b2f`（深底上对比度 ≥4.8）。
- 浅色电量栏与纸底完全一致：`--pane-bg-image` 不再在顶部安全区叠纯色 `--color-statusbar` 条，改为整块直接铺 `--paper-texture`——WebView 透传到状态栏下面时电量栏后面与正文是同一张牛皮纸，消除纯色接缝；`--color-statusbar`、`THEME_COLORS.light`、`theme-color`、`manifest`、`capacitor.config.json`、安卓 `app_window_background`/`PAPER_LIGHT` 全部同步到 `#decfaf`（原生兜底色）。
- 抽屉词条行 `⋯` 小菜单重做：`.record-row` 改为菜单定位基准（`.message__menu-wrap { position: static }`），菜单改为贴在行右下方向下展开（`top: calc(100% + 2px); right: var(--sp-1)`），宽度收紧到 `min-width: 132px`、`padding: var(--sp-1)`、`--color-surface-2` 底、行高 42px、`--radius-sm` 圆角；「删除记录」用 `--color-danger`、`:active` 用 `--color-danger-soft`，上方加 1px `--color-line` 分隔线；展开时按钮 `aria-expanded=true` 高亮 `--color-press`；靠近屏幕底部时 `Records.jsx` 按 `window.innerHeight - rect.bottom < 210` 加 `.message__menu--up` 向上翻转。
- 版本 1.5.11 / versionCode 13，APK 重新打包发布。
**为什么**：用户要求浅色纸底再深几档、其余表面只比纸底浅一档；浅色电量栏要与浅色纸底完全同色；抽屉词条右侧 `⋯` 弹出的小菜单观感丑、位置奇怪需要重做。
**基线**：headless Edge 390×844 浅色/深色/素笺核对设置页、模型选择器、抽屉词条行与两套菜单（向下展开/向上翻转），Gradle `assembleRelease` 编译通过并验证 APK 签名、版本号与 sha256。

## v1.5.10（已发版，versionCode 12）· 状态栏（电量那一栏）适配三套外观 + 跟随系统、浅色再深一档

**碰的层**：原生壳（新增 `ThemeBarsPlugin.java`、`MainActivity` 注册与刷色时机、`values/colors.xml`）＋视觉（`src/tokens.css` 浅色块、`src/theme.js` 同步原生状态栏并监听系统深浅、`index.html`、`manifest.webmanifest`、`capacitor.config.json`）＋文档（DESIGN §12）；未碰数据库结构、复习逻辑、`ai.js` 请求逻辑、`functions/`
**改了什么**：
- 状态栏/导航栏（电量那一栏）配色改为跟应用主题走：新增 Capacitor 插件 `ThemeBars`，`theme.js` 的 `applyTheme()` 每次切主题都调 `ThemeBars.set({ color, lightIcons })`——浅色 → `#e3d7bf` 深图标、深色 → `#141210` 浅图标、素笺 → `#f2f1ed` 深图标、跟随系统按 `prefers-color-scheme` 解析；「跟随系统」另挂 `matchMedia` 监听，系统切深浅时同步刷新。
- `MainActivity` 在 `onResume` / `onConfigurationChanged` 后用插件记住的主题配色重刷，避免 Capacitor SystemBars 按系统 night 模式覆盖；插件未下发前仍用 `PAPER_LIGHT/PAPER_DARK` 兜底。`styles.xml` 的透明状态栏 + EdgeToEdge 不变。
- 浅色再深一档：纸底 `#e7deca → #e3d7bf`（L:85%→82%），表面贴近纸底——`--color-surface #e9e1d3 → #e4dbc8`、`--color-surface-2 #ebe6db → #e6dfd1`、`--color-press #dbccae → #d9c8a6`、`--color-primary-soft #dde2d6 → #d5dccd`、`--color-statusbar #e3d7bf`；`--swatch-light-*`、`theme.js THEME_COLORS.light`、`index.html theme-color`、`manifest`、`capacitor.config.json backgroundColor`、安卓 `app_window_background`/`PAPER_LIGHT` 同步到 `#e3d7bf`。
- 版本 1.5.10 / versionCode 12，APK 重新打包发布。
**为什么**：用户反馈电量那一栏（状态栏）三套外观都没有适配、浅色系还要再深一点。
**基线**：headless Edge 390×844 浅色/深色/素笺逐屏核对设置页与模型选择器；Gradle `assembleRelease` 编译通过并验证 APK 签名与版本。

## v1.5.9（已发版，versionCode 11）· 浅色回调贴合牛皮纸、状态栏底色补齐、抽屉「更多」按钮对齐、默认模型改 DeepSeek

**碰的层**：视觉（`src/tokens.css` 浅色块、`src/theme.js`、`src/records.css`、`index.html`、`public/manifest.webmanifest`、安卓 `values/colors.xml` 与 `MainActivity`）＋行为（默认模型兜底，`src/ai.js` / `src/Chat.jsx` / `src/ModelPicker.jsx`）＋文档（DESIGN §12）；未碰数据库结构、复习逻辑、`ai.js` 的请求/代理逻辑、`functions/`
**改了什么**：
- 浅色回调：纸底 `#ede6d8 → #e7deca`（再深一点、去苍白感），功能表面贴近纸底只留轻灰度差——`--color-surface #f5f2ed → #e9e1d3`、`--color-surface-2 #faf9f7 → #ebe6db`、`--color-press #e2dacb → #dbccae`；主色/正文/危险色不变，深色与「素笺」不变。
- 状态栏底色补齐：`theme.js THEME_COLORS.light`、`index.html theme-color`、`manifest background_color/theme_color`、`values/colors.xml app_window_background`、`MainActivity PAPER_LIGHT` 五处统一到 `#e7deca`。
- 抽屉词条行的「更多」按钮由整行垂直居中改为对齐首行词条（`.record-row` `align-items: flex-start` + `.record-row__more` `margin-top: -3px`），三点不再浮在词条与预览行之间。
- 默认模型由 Gemini 改为 DeepSeek（`getDefaultService` 兜底、`Chat.jsx` 初始态与异常兜底、`ModelPicker` 兜底统一为 `'deepseek'`）。
- 版本 1.5.9 / versionCode 11，APK 重新打包发布；一并带上同版本号内的「1.5.8 续」配色升级、设置页重排、素笺主题。
**为什么**：用户复核认为浅色功能表面仍偏白不贴纸底、状态栏色未同步、抽屉更多按钮位偏、默认模型不应是 Gemini。
**基线**：headless Edge 390×844 逐屏核对浅色/深色/素笺（设置页、模型选择器、抽屉与放大行、提示词/清空弹窗、词条对话、复习）。

## v1.5.8 续（待发版，版本号与发布物料未改）· 配色升级（浅色提亮降浊、深色微调）、设置页视觉重排、新增第三套主题「素笺」

**碰的层**：视觉与界面层（`src/tokens.css`、`src/theme.js`、`src/strings.js`、`src/Icons.jsx`、`src/Settings.jsx`、`src/ModelSettings.jsx`、`src/PromptSettings.jsx`、`src/ModelPicker.jsx`、`src/settings.css`、`src/backup.css`、`src/app.css`、`src/chat.css`、`src/review.css`）＋文档（`docs/DESIGN.md`）；未碰数据库结构、复习逻辑、`ai.js`、`storage.js`、`functions/`、`android/`，版本号与发布物料未动
**改了什么**：
- **浅色主题升级**：将原偏暗偏浊的牛皮纸底 `#e3d2b4`（L:80%）提亮为柔和日光棉纸 `#ede6d8`（L:89%），功能表面饱和度严格低于纸底（`#f5f2ed` S:29% / `#faf9f7` S:23%），橄榄苔绿主色收深至 `#44583b` 提升对比度与清晰感；新增暖砖红危险语义色 `--color-danger #964336`。
- **深色主题保持稳定**：底色、表面与主色不变，补充 `--color-danger #d68378`、`--color-card-border` 与统一阴影变量。
- **新增第三套主题「素笺」（`mist`，暂定名）**：哑光石纸 `#f2f1ed` + 清透浮纸 `#fbfbfa` + 钢笔蓝黑主色 `#2c5170`，关闭纸纹噪点让英文与音标更锐利，同时微调阅读行高（`1.78`）、输入框轻浮阴影与卡片立体感；`prefers-color-scheme: dark` 增加 `:not([data-theme='mist'])` 保护。
- **设置页重排与升级**：分组顺序改为「模型与口令／对话／外观／数据」；头部改为居中主色标题 + 右侧 `CloseIcon`；每行补充克制的单色线性图标与内缩分割线；原生 `›` 字符替换为 `ChevronIcon`；`外观` 改为四列可视化迷你纸样选择器；`清空数据` 使用 `--color-danger` 区分；页脚版本信息用 `·` 分隔。
- **弹窗与微细节统一**：全局弹窗主确认按钮改为实底 `--color-primary`；修复 `ModelPicker` 型号输入框与密钥行排版；卡片、气泡、输入框、复习卡片与菜单接入统一的 `--color-card-border` / `--shadow-card` / `--composer-shadow` 变量。
**为什么**：原浅色底长期阅读偏暗偏黄、卡片有浮贴感；设置页层级偏平、无危险色区分且原有 3 胶囊方案容不下第 4 项主题；新增「素笺」提供更清透克制的现代词典阅读体验。
**基线**：headless Edge 390×844 与 360×740 逐屏核对浅色／深色／素笺三套主题（空态、抽屉、对话、复习起始与释义、设置页、模型选择器）。

## v1.5.8（已发版，versionCode 10）· 色调贴合牛皮纸（象牙表面＋橄榄苔绿主色）

**碰的层**：仅视觉 tokens（`src/tokens.css` 浅色／`[data-theme='dark']`／`@media prefers-color-scheme` 三处同步）＋文档（DESIGN §12）＋版本与发布物料；组件、数据库、逻辑、`ai.js`、`functions/` 均未动
**改了什么**：
- 浅色表面降饱和去黄：`--color-surface #ede0c6 → #eae0cc`、`--color-surface-2 #f4ead4 → #f2ebdc`、`--color-press #d5c19e → #d9caad`、`--color-outline #c8b38f → #c8b695`（原表面饱和度 52%／59% 高于纸底 46%，比纸底更黄更亮，像奶油黄贴片）。
- 主色由偏冷青绿换为与暖纸同色相的橄榄苔绿：浅色 `--color-primary #3b594b → #4a5a3f`、`--color-primary-soft #d5d9cb → #d9dabd`；深色 `--color-primary #89b09e → #97ae7f`、`--color-primary-soft #28332d → #2c3124`、`--color-on-primary #102019 → #131a10`。
- 纸底 `#e3d2b4`、墨色文字、深色纸底与表面、状态栏底色不变；`theme.js` / `index.html` theme-color / `manifest` 随纸底不用改。
- 版本 1.5.8 / versionCode 10，APK 重新打包发布；一并带上同版本号里的前两条（审美第二轮、设置页简化）。
**为什么**：用户反馈设置页与弹窗的功能区色调不好看、不贴合牛皮纸底；根因是表面比纸底更黄、主色偏冷青绿。定版口径写进 DESIGN §12。
**基线**：已提交并推送 main；headless Edge 390×844 逐屏核对浅色／深色（首页、设置页四组卡片、首轮提示词弹窗、未保存确认、清空数据确认、模型选择器、词条对话、复习起始页、复习释义卡、抽屉、书架）。

## v1.5.8 续（待发版，版本号与发布物料未改）· 设置页简化：首页改分组列表，提示词进编辑弹窗

**碰的层**：视觉（`settings.css` 重写、`ModelSettings.jsx` / `PromptSettings.jsx` / `Settings.jsx` 结构）＋文案（strings 增删）＋行为（SPEC R-6.4／6.5／6.6／6.7 改写）；RULES 未动，数据库仍为 v2，`ai.js` / `storage.js` / `functions/` 未动
**改了什么**：
- 设置首页重排为四个分组卡片：**模型与口令**（模型行＋访问口令行，合并原「模型」「代理」两段）、**对话**（首轮提示词、个人提示词各一行入口）、**数据**（导出备份＋副行「上次导出 · 时间」，合并原两行；导入备份；清空数据）、**外观**（主题三选一）。首页总高约一屏（844 高屏幕不需滚动），不再被两个大文本框占满。
- 提示词改成「行入口＋编辑弹窗」：行尾显示状态（默认／已自定义／已填写／未填写）；点行打开整屏弹窗（一句说明＋占满剩余高度、内部滚动、无拖拽角标的输入框＋「恢复默认／清空」＋「保存」）。保存即关闭并刷新状态；保存失败留在弹窗内提示；有未保存修改时关闭先问「放弃未保存的修改？」；「恢复默认／清空」只改草稿。个人提示词加占位示例「例如：用中文解释，多给日常例句。」
- 模型卡并入分组行 `.model-row`（去掉单独描边的 `.model-card`）；主题胶囊按钮用 `::after` 把点击热区补到 44px（视觉仍 30px）；页脚版本信息居中一行小字；「使用说明」整段从设置页移除。
- strings：增 `sectionChat` / `themeRow` / `promptDefault` / `promptCustom` / `promptFilled` / `promptEmpty` / `personalPromptPlaceholder`，删 `sectionProxy` / `sectionPrompts` / `sectionNotes` / `userNote` / `promptSaved`。
**为什么**：原设置页平铺两段大 textarea，手指一碰输入框就截走页面滚动，且「模型／代理／提示词／数据／使用说明」五段信息没有主次；按主流 AI 应用设置页的做法改成「列表进、弹窗改」。
**基线**：未入库；headless Edge 390×844 与 360×740 逐屏核对浅色／深色（首页、两个提示词弹窗、未保存确认、保存后状态、模型选择器、访问口令弹窗）。

## v1.5.8（待发版，版本号与发布物料未改）· 审美优化：主色收回可点处、线框换灰度、图标圆角收拢

**碰的层**：视觉（组件样式、图标归属 Icons.jsx）＋文案（strings 增删键）；未碰数据库结构、复习逻辑、ai.js、functions/、android/
**改了什么**：
- 抽屉词条区降噪：行内状态标签（已解释／生成中／未完成）由主色改为次要灰度；未完成行的预览不再重复状态词，改显示「还没有释义」；「词条」栏目标题收到 14px（与设置页分区标题同级）；筛选激活态只保留主色图标（去掉浅绿底块）；行尾「更多」由字符 `⋯` 换成 `Icons.jsx` 的 `MoreIcon`；底部齿轮改次要灰度。
- 主色收回：对话页头部两个图标按钮、抽屉底部齿轮、列表「更多」统一压到 `--color-text-soft`，主色只留在可点重点（发送键、主按钮、激活的筛选图标、到期徽标）。
- 线框减重：用户气泡、复习释义卡、复习范围列表去掉外描边，靠 surface 与纸底的灰度差分层；释义卡圆角与范围列表统一为 `--radius-card`；「下一个／完成」主按钮圆角改为 `--radius-card`，与起始页、自由复习按钮一致。
- 去重：模型选择器与「编辑复习时显示的内容」两个弹窗去掉与标题重复的绿色 eyebrow 小标题，同时删掉 `modelSettingsEyebrow` / `backEditorEyebrow` 两个文案键；新增 `recordPreviewEmpty`。
- 触感与细节：`.icon-btn` 补按压态 `--color-press`；消息操作与菜单项按压色由 `--color-surface`（与菜单同色、按下不可见）改 `--color-press`；输入框 placeholder 显式用 `--color-text-soft`；复制／提示／更多三个操作图标收进 `Icons.jsx`，行内统一 18px。
**为什么**：按 DESIGN §8 三问复检——一屏主色更少、层级靠灰度不靠线框、留白更安静；未新增变量、未在组件里新增 px 与颜色字面量。
**基线**：未入库；以 headless Edge 390×844 逐屏核对浅色／深色。版本号仍为 1.5.7.1 / versionCode 9，发版时统一升。

## v1.5.7.1 · 纸纹观感恢复反重力原版（只换资源，不换设计）

**碰的层**：视觉资源（纸纹贴图）；数据库不变、无迁移
**改了什么**：
- 1.5.7 用纯 Python 自写的值噪声重画了纸纹，颗粒/斑驳走向和反重力原版不一致（偏块状、有横向条纹），观感不对。
- 改为把 1.5.6 的三层 `feTurbulence` SVG 原样交给浏览器栅格化（同 seed、同 baseFrequency、同 numOctaves、同 alpha），导出 2x PNG 三张：`public/paper/paper-fiber.png`(622×622)、`paper-grain.png`(520×520)、`paper-mottle.png`(746×746)，CSS 尺寸仍是 311/260/373px 平铺；已并排截图核对原 SVG 与新 PNG 的均值/方差与放大观感一致。
- 抽屉拖动仍是 1.5.7 的无重渲染写法（用户确认已不卡），状态栏仍是 1.5.7 的日/夜牛皮纸色窗口资源；设置页导入导出与对话页无提醒不变。
- 版本号改为四段式 1.5.7.1 / versionCode 9（版本比较只看 versionCode，versionName 可加后缀）。

## v1.5.7 · 真正修好抽屉卡顿 + 状态栏牛皮纸色（1.5.5/1.5.6 的修法没打中根因）

**碰的层**：视觉（纸纹资源、安卓主题底色）＋ 行为（抽屉拖动实现）；数据库不变、无迁移
**改了什么**：
- 状态栏仍显绿的根因：Capacitor 9 `SystemBars.setStyle()` 每次都会用主题 `android:windowBackground` 重设 `DecorView` 背景，而 `AppTheme.NoActionBar` 里该属性一直是 `@color/ic_launcher_background`（品牌绿 #4A6B5D），把 `MainActivity` 设的牛皮纸色盖掉了。
  - 新增 `res/values/colors.xml`（`app_window_background` #E3D2B4）与 `res/values-night/colors.xml`（#141210），`AppTheme.NoActionBar` 的 `windowBackground` 改指向它；启动页 `AppTheme.NoActionBarLaunch` 仍保留品牌绿。
- 抽屉卡顿的根因：浅色纸纹 `--paper-texture` 是三层 `feTurbulence` SVG 滤镜，抽屉滑入视口时 WebView 现场栅格化很慢（`will-change` 救不了）。
  - 纸纹换为预生成的 128px 可平铺 PNG 噪点（细颗粒＋纸浆斑驳＋横向纤维，按 256px 平铺，base64 内联，12KB），视觉与原来一致。
  - 抽屉拖动去掉 `dragging` React state：拖动开始直接 `classList.add('track--dragging')`，松手/取消再移除，拖动全程零重渲染。
- 设置页「上次导出 / 导出备份 / 导入备份」与对话页去掉导出提醒保持 1.5.6 状态不变。
- 版本号 1.5.7 / versionCode 8（APK 重新打包发布）。

## v1.5.6 · 恢复设置页的导入导出（只保留去掉对话页导出提醒）

**碰的层**：行为（设置页），数据库不变、无迁移
**改了什么**：
- 设置页恢复「上次导出」「导出备份」「导入备份」三行与导出逻辑（1.5.4 及之前的原样）。
- 对话页顶部的“还没有导出过备份 / 已经 N 天没有导出备份了”提醒保持移除。
- 版本号 1.5.6 / versionCode 7（APK 重新打包发布）。

## v1.5.5 · 抽屉拖动不再卡顿、状态栏统一牛皮纸色、去掉对话页导出提醒

**碰的层**：视觉（状态栏配色）＋ 行为（抽屉拖动方式、移除导出入口）；数据库不变、无迁移
**改了什么**：
- 抽屉拖动：不再每帧 setState 重渲染整页、不再每帧探测抽屉宽度；拖动时直接改 .track 的 transform，松手交回 class 过渡；.track 加 will-change: transform，避免拖纸纹时每帧重绘。
- 状态栏：--color-statusbar 浅色改为牛皮纸 #e3d2b4、深色为 #141210；MainActivity 状态栏/导航栏底色与图标随系统深浅切换（浅底深图标）；styles.xml 默认 windowLightStatusBar=true；theme.js 的 theme-color 同步为新配色。
- 去掉对话页顶部的“未导出备份”提醒（1.5.6 已把设置页的导出备份放回）。
- 版本号 1.5.5 / versionCode 6（APK 重新打包发布）。

## v1.5.4 · 第一档视觉统一（牛皮纸浅色配色、纸纹肌理、图标与圆角收拢）

**碰的层**：视觉（tokens 与样式）＋ JSX 里的图标；未改数据库结构、数据逻辑、原生壳与版本号
**改了什么**：
- 浅色配色改为牛皮纸系：纸底 #e3d2b4、卡片 #ede0c6、高亮页 #f4ead4、按压 #d5c19e、主色深苔绿 #3b594b、文字 #29221b / #5c5042；index.html 与 manifest 的 theme/bg 同步。
- 新增纯 SVG 无缝纸纹 `--paper-texture`（三层互质尺寸噪点），铺在 body、.pane、.overlay、.review-screen、.review-footer；外壳用 `--pane-bg-image` 保留安全区顶部品牌绿条，绿色条不被纸纹着色；深色模式纸纹为 none。
- 圆角收拢为 --radius-sm/--radius/--radius-card/--radius-dialog/--radius-pill；阴影暖化减重为 --shadow-menu/--shadow-dialog；等宽字体统一为 --font-mono；粗体 600/650 收回 500。
- 新增 Icons.jsx（CloseIcon / BackIcon），替换全部弹窗关闭符“×”（含更新弹窗三处）与复习页 CSS 伪元素图标；复习选中对勾由 #fff 改为 var(--color-on-primary)。
- 抽屉搜索框与书架新建输入框保持 44px 触控高度（未采纳副本里把 min-height 44 删成 38 的改动）。

## v1.5.3 · 输入框即时清空、默认英文回复

**碰的层**：行为（前端），不改数据库结构、不迁移
**改了什么**：
- 对话输入框：点发送后立即清空，不再等 AI 生成完才消失；发送未成功时把内容放回输入框。
- 首轮默认提示词：新增“默认全程用英文回复，除用户明确要求中文/翻译外不使用中文”。
- 旧版默认提示词自动升级：此前保存的旧默认值（单独提示词与旧词条里记录的提示词）按新默认生效，用户自己改过的保持原样。
**为什么**：用户反馈输入框滞留、首轮回复出现中文。

## v1.5.0 · 界面重构（代码实现，实机验收待完成）

**碰的层**：行为／视觉／文案；契约层未改，数据库仍为 2，无迁移。

**改了什么**
- 抽屉改为品牌头部、按需聚焦搜索、三项导航、词条列表与底部设置；书架和书内支持两级返回。
- 对话空态收为一句英文；Enter 只换行；回底按钮仅显示箭头，生成中呼吸动效。
- 设置页模型收为单块；首轮与个人提示词独立保存；说明区和版本元信息调整。
- 新增与调整的界面数值统一引用 tokens；未改动的数据、AI、代理与复习逻辑。

**验收状态**：构建结果以本次提交对应的 GitHub Actions 为准；iPhone 与浏览器实机项目尚待逐项验收。

**基线**：docs/baseline/v1.5/ 截图待实机验收后补齐。

---

**碰的层**：SPEC 重写、DESIGN 新建、RULES 重组；契约层无变更（数据库仍是 2，无迁移）。

**改了什么**

- 规格拆成 RULES／SPEC／DESIGN／CHECKLIST 四份，规格不再写像素与排布。
- 抽屉：品牌名＋放大镜＋三项导航（新对话／复习／书架）＋词条列表＋底部设置；搜索改为点开才出现；复习入口并入导航并带到期数。
- 对话页：空状态收成一句英文；Enter 只换行，只有发送键可发；删掉输入栏下方提示行。
- 对话页：回到底部改为纯向下箭头按钮，生成中只有呼吸动效，不出现文字。
- 设置：模型区收成一块，写"已选择"，点整块进选择器；首轮与个人提示词分开保存；说明区换成一句使用说明。
- 文案允许中英混排：引导语用英文，系统状态与设置仍用中文。

**为什么不升数据库版本**：本次不改任何字段、索引、迁移，纯界面与文案。

**冻结**：本版审美调整一轮内结束，下一轮另起记录。

---

## 模板

\`\`\`
## vX.Y.Z · 一句话

**碰的层**：（契约／行为／视觉）＋ 是否升数据库版本、是否迁移
**改了什么**：（3～6 条）
**为什么**：（一句）
**基线**：docs/baseline/vX.Y.Z/（三张图）
\`\`\`