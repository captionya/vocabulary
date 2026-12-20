# Android APK 构建说明

本项目使用 Capacitor 9 将现有网页装入 Android WebView。网页业务逻辑与数据库结构保持不变。

## 环境要求

- macOS
- Node.js 24 或更新的 24.x
- Android Studio，以及 Android SDK Platform 37
- JDK 21 或更新版本（以下命令使用 Android Studio 自带 JBR）
- Capacitor 9.x

## 从源码构建 Release APK

在仓库根目录执行：

```sh
export ANDROID_HOME="$HOME/Library/Android/sdk"
export JAVA_HOME="/Applications/Android Studio.app/Contents/JBR/Contents/Home"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

npm install
VITE_PROXY_URL="https://vocabulary-a97.pages.dev/api/chat" npm run build
npm run sync:android

cd android
./gradlew assembleRelease
```

> **不要直接跑 `npx cap sync android`**：`vite build` 会把 `public/`（含托管用的 `public/apk/vocabulary.apk`）原样拷进 `dist/`，裸 `cap sync` 会把它再拷进 `android/app/src/main/assets/public/apk/`——等于把上一版整包打进新 APK 里，每发一版体积涨约 1.25MB（1.5.4～1.5.12 就这么从 1.3MB 涨到了 12MB）。`npm run sync:android` = `cap sync android` + `node scripts/sync-android.mjs`，同步完会删掉安卓资源里的 `apk/`；安装包只由网站托管给「应用内更新」下载。正常体积约 1.3MB，打完可用 `unzip -l ... | grep assets/public/apk` 确认为空。

产物路径：

```text
android/app/build/outputs/apk/release/app-release.apk
```

首次生成 Android 工程时，先在仓库根目录执行 `npx cap add android`，再执行上面的构建步骤。

## 签名配置

正式 Release 必须使用个人 release keystore，不允许回退到 debug 签名。

1. 将 `android/keystore.properties.example` 复制为 `android/keystore.properties`。
2. 只在本机编辑 `android/keystore.properties`，填写其中两个密码字段。
3. 确认 keystore 文件位于配置的 `storeFile` 路径。
4. `android/keystore.properties`、`.jks` 和 `.keystore` 已列入忽略规则，禁止提交或分享这些文件及密码。

## 覆盖安装与版本号

每次发布新版 APK，覆盖安装前 `versionCode` 必须比已安装版本 +1，否则 Android 可能拒绝覆盖安装。当前默认基准见 `android/app/build.gradle`（1.5.2 起为 `versionCode 3`、`versionName "1.5.2"`）；每次发版先把它加 1，也可在构建时用 `-PversionCode=N` 与 `-PversionName=x` 覆盖。

也可以在构建时从命令行覆盖，例如：

```sh
cd android
./gradlew assembleRelease -PversionCode=4 -PversionName=1.5.3
```

安装更新时，必须使用相同的 applicationId（`com.captionya.vocab`）和同一签名密钥。卸载旧版可能导致应用本地数据丢失；正常更新请直接覆盖安装。

## 应用内更新（1.5.2 起）

- 入口：设置页底部「检查更新」（仅安卓 APK 内显示，网页版不显示）。
- 流程：拉取 `https://vocabulary-a97.pages.dev/apk/latest.json`，与 `AppUpdaterPlugin.getVersion()` 读到的本机 `versionCode` 比较；有新版本时由原生插件下载 APK 到缓存目录，校验 `sha256` 与签名证书（必须与当前应用一致）后通过 FileProvider 调起系统安装器。
- 需要 `REQUEST_INSTALL_PACKAGES` 权限；首次更新时应用会跳到系统设置页，让用户打开「允许来自此来源的应用」，返回后再点「我已允许，继续更新」。
- 相关文件：`src/updater.js`、`src/Settings.jsx`、`android/.../AppUpdaterPlugin.java`、`MainActivity.java`（`registerPlugin(AppUpdaterPlugin.class)`）。

## GitHub Actions 自动发版（推荐，手机也能发）

产物与线上链路不变（`public/apk/vocabulary.apk` + `latest.json` → Cloudflare Pages → 应用内更新），只是「打包 + 写清单 + 推送」改由云端 `Release APK` workflow（`.github/workflows/release-apk.yml`）完成，不需要在 Mac 本地打包。

### 一次性配置：仓库 Secrets

仓库 Settings → Secrets and variables → Actions 里需要 4 个 Secret（只填一次）：

| Secret | 内容 |
|---|---|
| `KEYSTORE_BASE64` | `base64 < ~/keys/vocab/vocab-release.jks \| tr -d '\n'` 的输出 |
| `KEYSTORE_PASSWORD` | `android/keystore.properties` 里的 `storePassword` |
| `KEY_ALIAS` | `vocab` |
| `KEY_PASSWORD` | `android/keystore.properties` 里的 `keyPassword` |

workflow 运行时把 keystore 还原到 `$RUNNER_TEMP/vocab-release.jks`（不进提交、不回显），再写 `android/keystore.properties`。

### 发一次新版

任选一种：

1. **改版本号推送（手机/电脑都行）**：把 `package.json` 的 `"version"` 改成新版本号（如 `1.5.17`），提交到 `main`。workflow 检测到 `package.json` 版本 ≠ `latest.json` 的 `versionName` 就自动发版；更新说明（`notes`）取这次提交的标题，所以提交标题直接写成给用户看的话。
2. **手动触发**：GitHub 仓库 Actions → 左侧 `Release APK` → `Run workflow`，可填 `notes`（留空则用最新提交标题）。此方式即使版本号没变也会重打一次包，`versionCode` 照样 +1。

workflow 做的事：Node 24 + JDK 21 + Android SDK（`platforms;android-37.0`、`build-tools;36.0.0`）→ `npm ci` → `vite build`（`VITE_PROXY_URL` 指向线上代理）→ `npm run sync:android` → `./gradlew assembleRelease` → 校验 APK（存在、无 `assets/public/apk`、`apksigner verify`）→ 覆盖 `public/apk/vocabulary.apk`、更新 `public/apk/latest.json`（`versionCode` = 上一版 +1，`versionName` 取 `package.json`，`sha256` 重算）→ 回写 `android/app/build.gradle` 默认版本号 → 提交并推回 `main` → 建 GitHub Release（附件为 APK）→ 轮询线上 `latest.json` 确认部署生效。

**构建或校验失败就不发版**：不会改动 `latest.json`，线上旧版不受影响；失败原因看 Actions 里 `Release APK` 那次的红色步骤日志。

### 分工约定（避免两边打架）

- **发版只在 Actions 做**：本地不再手动改 `public/apk/*`、不再手动打 release 包。本地只是开发 + `git push`；想试新包可以本地 `./gradlew assembleRelease` 只装不发（不要 push APK、不要改 `latest.json`）。
- **回电脑开工前先同步**：`git pull --rebase`（云端 workflow 会往 `main` 提交 `public/apk/*` 和 `build.gradle` 版本号，本地要拉下来再动）。
- **`android/keystore.properties` 与 `*.jks` 仍不进仓库**，Secrets 里只存一份。

### 本地手动发版（旧流程，仅作兜底）

### 发布一次新版本（发版清单）

1. 把 `android/app/build.gradle` 里默认 `versionCode` +1、`versionName` 改成新版本号（或构建时用 `-PversionCode` / `-PversionName`）。
2. 按上面步骤构建 Release APK，并用 `shasum -a 256` 记录 APK 的 SHA-256。
3. 把该 APK 放到 `main` 分支的 `public/apk/vocabulary.apk`（覆盖旧文件，文件名不变）。
4. 把 `main` 分支的 `public/apk/latest.json` 改成新版本信息：
   ```json
   {
     "versionCode": 4,
     "versionName": "1.5.3",
     "apkUrl": "https://vocabulary-a97.pages.dev/apk/vocabulary.apk",
     "sha256": "<新 APK 的 SHA-256，小写十六进制>",
     "notes": "这一版改了什么（会显示在更新弹窗里）"
   }
   ```
5. 推送 `main` 后等 Cloudflare Pages 部署完成（约 1 分钟）；验证 `curl -s https://vocabulary-a97.pages.dev/apk/latest.json` 返回新的 `versionCode`。
6. 旧版 APK 里点「检查更新」即可一键下载并安装。`public/_headers` 已给 `latest.json` 配了 `Access-Control-Allow-Origin: https://localhost`（安卓壳的页面来源），`vite.config.js` 已把 `/apk/` 排除出网页 Service Worker 预缓存，这两处不要删。

## 核对签名证书指纹

使用与构建时相同的 keystore 检查证书：

```sh
keytool -list -v -keystore /Users/sheep/keys/vocab/vocab-release.jks -alias vocab
```

核对 SHA-256 指纹。也可以检查 APK 实际签名：

```sh
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs app/build/outputs/apk/release/app-release.apk
```

APK 输出中的 signer certificate SHA-256 digest 应与 keystore 证书指纹一致。不要把密码写进命令、终端记录或仓库文件。

## 代理地址

网页默认仍请求同源的 `/api/chat`。构建 APK 时通过 `VITE_PROXY_URL` 将请求指向正式线上代理：

```sh
VITE_PROXY_URL="https://vocabulary-a97.pages.dev/api/chat" npm run build
```

不设置该环境变量时，网页版代理路径保持原样。

## Service Worker 与备份

原有 Service Worker 仅在网页平台注册；原有网页导出逻辑不变。Android 原生平台将备份 JSON 写入 Cache，再通过系统分享面板交给用户保存。导入仍使用系统文件选择器选择 JSON 备份文件。
