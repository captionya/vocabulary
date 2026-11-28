// service worker 模板：版本号和预缓存清单由 vite.config.js 在构建时填入
const VERSION = 'dev' /*VERSION*/
const PRECACHE = [] /*PRECACHE*/
const CACHE = 'app-' + VERSION
const TIMEOUT_MS = 3000 // 联网优先：几秒内拿不到就用缓存

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))
      )
  )
  // 故意不调用 skipWaiting：新版本等用户点"刷新"才接管
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return // 模型请求永远不缓存
  event.respondWith(networkFirst(req))
})

async function networkFirst(req) {
  const cache = await caches.open(CACHE)
  const net = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone())
    return res
  })
  net.catch(() => {})
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)
  )
  try {
    return await Promise.race([net, timeout])
  } catch (err) {
    const cached =
      (await cache.match(req)) ||
      (req.mode === 'navigate' ? await cache.match('/') : undefined)
    if (cached) return cached
    return net // 没有缓存可用，只能等网络
  }
}
