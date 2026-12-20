import { Capacitor, registerPlugin } from '@capacitor/core'

/** 线上更新清单（由 Cloudflare Pages 托管，源文件在仓库 public/apk/latest.json） */
export const UPDATE_MANIFEST_URL = 'https://vocabulary-a97.pages.dev/apk/latest.json'

const AppUpdater = registerPlugin('AppUpdater')

/** 是否运行在安卓 APK 壳里（只有壳内才有安装更新的能力） */
export function canSelfUpdate() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
}

export class UpdateError extends Error {
  constructor(kind, message) {
    super(message)
    this.name = 'UpdateError'
    this.kind = kind
  }
}

/** 读取本机安装的 versionCode / versionName；读不到返回 null */
export async function getInstalledVersion() {
  if (!canSelfUpdate()) return null
  try {
    const info = await AppUpdater.getVersion()
    return {
      versionCode: Number(info.versionCode) || 0,
      versionName: String(info.versionName || ''),
    }
  } catch (_) {
    return null
  }
}

/**
 * 拉取线上最新版本信息并与本机 versionCode 比较。
 * @returns {Promise<{current: {versionCode: number, versionName: string}, latest: any, hasUpdate: boolean}>}
 */
export async function checkUpdate() {
  const current = await getInstalledVersion()
  if (!current) throw new UpdateError('unsupported', '当前环境不支持应用内更新')
  let res
  try {
    res = await fetch(UPDATE_MANIFEST_URL, { cache: 'no-store' })
  } catch (e) {
    throw new UpdateError('network', `NetworkError: ${(e && e.message) || e}`)
  }
  if (!res.ok) throw new UpdateError('server', `HTTP ${res.status}`)
  let latest
  try {
    latest = await res.json()
  } catch (_) {
    throw new UpdateError('format', '更新清单不是有效的 JSON')
  }
  if (
    !latest ||
    typeof latest.versionCode !== 'number' ||
    typeof latest.apkUrl !== 'string' ||
    !latest.apkUrl.startsWith('https://')
  ) {
    throw new UpdateError('format', '更新清单缺少 versionCode / apkUrl')
  }
  return { current, latest, hasUpdate: latest.versionCode > current.versionCode }
}

/** 是否已经允许“安装未知应用” */
export async function canInstallPackages() {
  if (!canSelfUpdate()) return false
  try {
    return Boolean((await AppUpdater.canInstallPackages()).allowed)
  } catch (_) {
    return false
  }
}

/** 打开系统设置里本应用的“安装未知应用”开关 */
export async function openInstallPermissionSettings() {
  if (!canSelfUpdate()) return false
  try {
    await AppUpdater.openInstallPermissionSettings()
    return true
  } catch (_) {
    return false
  }
}

/**
 * 下载并调起系统安装界面。
 * @param {{apkUrl: string, sha256?: string}} latest
 * @param {(percent: number) => void} [onProgress]
 * @returns {Promise<{status: 'installerOpened'|'needPermission', sha256?: string}>}
 */
export async function downloadAndInstall(latest, onProgress) {
  if (!canSelfUpdate()) throw new UpdateError('unsupported', '当前环境不支持应用内更新')
  let handle = null
  if (onProgress) {
    try {
      handle = await AppUpdater.addListener('downloadProgress', (data) => {
        onProgress(Math.max(0, Math.min(100, Number(data && data.percent) || 0)))
      })
    } catch (_) {
      handle = null
    }
  }
  try {
    return await AppUpdater.downloadAndInstall({
      url: latest.apkUrl,
      sha256: latest.sha256 || '',
    })
  } catch (e) {
    throw new UpdateError('download', (e && e.message) || String(e))
  } finally {
    if (handle) {
      try {
        await handle.remove()
      } catch (_) {
        /* ignore */
      }
    }
  }
}