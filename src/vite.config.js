import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

// Cloudflare Pages 构建时会提供 CF_PAGES_COMMIT_SHA；本地没有就记为 dev
const sha = process.env.CF_PAGES_COMMIT_SHA

export default defineConfig({
  plugins: [preact()],
  define: {
    __APP_VERSION__: JSON.stringify(sha ? sha.slice(0, 7) : 'dev'),
  },
})
