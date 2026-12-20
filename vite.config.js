import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

// Cloudflare Pages 构建时会提供 CF_PAGES_COMMIT_SHA；本地没有就记为 dev
const sha = process.env.CF_PAGES_COMMIT_SHA
const version = sha ? sha.slice(0, 7) : 'dev'

/** 递归列出目录下所有文件，返回以 / 开头的网址路径 */
function listFiles(dir, base = dir) {
  /** @type {string[]} */
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFiles(full, base))
    else out.push('/' + path.relative(base, full).split(path.sep).join('/'))
  }
  return out
}

/** 构建完成后，把版本号和文件清单填进 service worker 模板，输出到 dist/sw.js */
function swPlugin() {
  let root = ''
  let outDir = ''
  return {
    name: 'sw-build',
    apply: 'build',
    configResolved(config) {
      root = config.root
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const template = fs.readFileSync(path.resolve(root, 'src/sw.js'), 'utf8')
      // /apk/ 下是给安卓壳检查更新用的安装包与清单，不进网页离线预缓存
      const files = listFiles(outDir).filter((f) => f !== '/sw.js' && !f.startsWith('/apk/'))
      const source = template
        .replace("'dev' /*VERSION*/", () => JSON.stringify(version))
        .replace('[] /*PRECACHE*/', () => JSON.stringify(['/', ...files]))
      fs.writeFileSync(path.join(outDir, 'sw.js'), source)
    },
  }
}

export default defineConfig({
  plugins: [preact(), swPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
})
