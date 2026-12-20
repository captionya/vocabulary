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
npx cap sync android

cd android
./gradlew assembleRelease
```

产物路径：

```text
android/app/build/outputs/apk/release/app-release.apk
```

首次生成 Android 工程时，先在仓库根目录执行 `npx cap add android`，再执行上面的构建步骤。

## 签名配置

正式 Release 必须使用个人 release keystore，不允许回退到 debug 签名。

1. 将 `android/keystore.properties.example` 复制为 `android/keystore.properties`。
2. 只在本机编辑 `android/keystore.properties`，填写自己的 `storePassword` 与 `keyPassword`。
3. 确认 keystore 文件位于配置的 `storeFile` 路径。
4. `android/keystore.properties`、`.jks` 和 `.keystore` 已列入忽略规则，禁止提交或分享这些文件及密码。

## 覆盖安装与版本号

每次发布新版 APK，覆盖安装前 `versionCode` 必须比已安装版本 +1，否则 Android 可能拒绝覆盖安装。默认基准为 `versionCode 1`、`versionName "1.5.0"`；可用 `-PversionCode=N` 与 `-PversionName=x` 覆盖。

也可以在构建时从命令行覆盖，例如：

```sh
cd android
./gradlew assembleRelease -PversionCode=2
```

安装更新时，必须使用相同的 applicationId（`com.captionya.vocab`）和同一签名密钥。卸载旧版可能导致应用本地数据丢失；正常更新请直接覆盖安装。

## 核对签名证书指纹

使用与构建时相同的 keystore 检查证书：

```sh
keytool -list -v -keystore /Users/sheep/keys/vocab/vocab-release.jks -alias vocab
```

核对 SHA-256 指纹。也可以检查 APK 实际签名：

```sh
"$ANDROID_HOME/build-tools/37.0.0/apksigner" verify --print-certs app/build/outputs/apk/release/app-release.apk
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
