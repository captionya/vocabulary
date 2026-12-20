// cap sync 会把整个 dist/ 原样拷进 android/app/src/main/assets/public，
// 而 dist/apk/（来自 public/apk/）是给网站托管「应用内更新」用的安装包与清单，
// 不是安卓壳要用的资源。如果留在里面，每打一版新 APK 都会把上一版整包背进去，
// APK 从 1.3MB 一路涨到 12MB+。所以同步完立刻从安卓资源里删掉这份 apk/。
import fs from 'node:fs'
import path from 'node:path'

const target = path.resolve('android/app/src/main/assets/public/apk')

if (!fs.existsSync(path.resolve('android/app/src/main/assets/public'))) {
  console.error('找不到 android/app/src/main/assets/public，先跑 npx cap sync android')
  process.exit(1)
}

fs.rmSync(target, { recursive: true, force: true })

if (fs.existsSync(target)) {
  console.error('没能移除安卓资源里的 apk 目录：' + target)
  process.exit(1)
}

console.log('已从安卓资源移除 apk/（安装包只由网站托管，不打进 APK 自己）')