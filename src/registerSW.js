import { Capacitor } from '@capacitor/core'

/**
 * 注册 service worker。
 * 有新版本在等待时调用 onUpdate(registration)，由界面提示用户刷新。
 * @param {(reg: ServiceWorkerRegistration) => void} onUpdate
 */
export function registerSW(onUpdate) {
  if (Capacitor.isNativePlatform()) return
  if (!('serviceWorker' in navigator)) return
  if (!import.meta.env.PROD) return

  let hasController = Boolean(navigator.serviceWorker.controller)
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hasController) {
      hasController = true // 首次安装接管页面，不需要刷新
      return
    }
    if (reloading) return
    reloading = true
    window.location.reload()
  })

  navigator.serviceWorker
    .register('/sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      const notify = () => {
        if (reg.waiting && navigator.serviceWorker.controller) onUpdate(reg)
      }
      notify()
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing
        if (!worker) return
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed') notify()
        })
      })
      // 从后台切回前台时检查有没有新版本
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {})
      })
    })
    .catch((err) => console.error('service worker 注册失败', err))
}

/**
 * 用户点了"刷新"：让等待中的新版本接管（接管后页面自动重载）。
 * @param {ServiceWorkerRegistration} reg
 */
export function applyUpdate(reg) {
  if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' })
}
