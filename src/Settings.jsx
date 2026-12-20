import { useEffect, useRef, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { getSetting, setSetting, storageInfo } from './storage.js'
import { applyTheme } from './theme.js'
import {
  applyImport,
  daysSince,
  exportBackup,
  getCounts,
  parseBackup,
  planImport,
} from './backup.js'
import { clearAllData } from './clearData.js'
import { ConfirmDialog, ErrorLine } from './Dialog.jsx'
import { CloseIcon } from './Icons.jsx'
import { ModelSettings } from './ModelSettings.jsx'
import { PromptSettings } from './PromptSettings.jsx'
import { toUiError } from './uiError.js'
import {
  canInstallPackages,
  canSelfUpdate,
  checkUpdate,
  downloadAndInstall,
  getInstalledVersion,
  openInstallPermissionSettings,
} from './updater.js'
import { Modal } from './Modal.jsx'
import './backup.css'
import './settings.css'

/* global __APP_VERSION__ */
/** @type {string} 构建时由 vite.config.js 注入 */
const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev'

const PERSIST_LABELS = {
  granted: S.persistGranted,
  denied: S.persistDenied,
  unsupported: S.persistUnsupported,
  unknown: S.persistUnknown,
}

function lastExportText(timestamp) {
  if (!timestamp) return S.lastExportNever
  const days = daysSince(timestamp)
  return days === 0 ? S.lastExportToday : fmt(S.lastExportDays, { n: days })
}

function clearSteps(counts) {
  return [
    {
      title: S.clearTitle,
      lines: [fmt(S.clearLine, counts)],
      softLines: [S.clearKeep],
    },
    {
      title: S.confirmAgain,
      lines: [fmt(S.clearAgain, counts)],
      confirmText: S.clearAction,
    },
  ]
}

/**
 * 设置页
 * @param {object} p
 * @param {() => void} p.onClose
 * @param {import('./prefs.js').Prefs} p.prefs
 * @param {(name: string, value: any) => void} p.onPref
 */
export function Settings({ onClose, prefs, onPref, onDataChanged }) {
  const [lastExportAt, setLastExportAt] = useState(undefined)
  const [themeMode, setThemeMode] = useState('system')
  const [busy, setBusy] = useState(false)
  const [doneMsg, setDoneMsg] = useState('')
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(null) // 等待用户确认的导入计划
  const [clearing, setClearing] = useState(null) // 等待用户确认的清空：{ entries, books }
  const fileRef = useRef(null)
  /** 是否在安卓 APK 壳里（壳内才显示“应用更新”，网页版不显示） */
  const nativeApp = canSelfUpdate()
  const [nativeVersion, setNativeVersion] = useState(null)
  /** 应用内更新弹窗：null 或 { phase: 'checking'|'latest'|'available'|'downloading'|'needPermission'|'installer'|'failed', ... } */
  const [update, setUpdate] = useState(null)

  async function refreshLastExport() {
    try {
      setLastExportAt((await getSetting('lastExportAt')) || null)
    } catch (_) {
      setLastExportAt(null)
    }
  }

  useEffect(() => {
    refreshLastExport()
    getSetting('theme').then((value) => setThemeMode(value || 'system')).catch(() => {})
    if (nativeApp) {
      getInstalledVersion().then((v) => { if (v) setNativeVersion(v) }).catch(() => {})
    }
  }, [])

  async function onCheckUpdate() {
    setUpdate({ phase: 'checking' })
    try {
      const r = await checkUpdate()
      if (r.hasUpdate) setUpdate({ phase: 'available', current: r.current, latest: r.latest })
      else setUpdate({ phase: 'latest', current: r.current })
    } catch (e) {
      setUpdate({
        phase: 'failed',
        title: S.updateCheckFailed,
        message: (e && e.message) || String(e),
        retry: { type: 'check' },
      })
    }
  }

  async function onStartUpdate(latest) {
    if (!(await canInstallPackages())) {
      await openInstallPermissionSettings()
      setUpdate({ phase: 'needPermission', latest })
      return
    }
    setUpdate({ phase: 'downloading', latest, percent: 0 })
    try {
      const r = await downloadAndInstall(latest, (percent) => {
        setUpdate((u) => (u && u.phase === 'downloading' ? { ...u, percent } : u))
      })
      if (r && r.status === 'needPermission') setUpdate({ phase: 'needPermission', latest })
      else setUpdate({ phase: 'installer', latest })
    } catch (e) {
      setUpdate({
        phase: 'failed',
        title: S.updateDownloadFailed,
        message: (e && e.message) || String(e),
        retry: { type: 'download', latest },
      })
    }
  }

  async function onExport() {
    setBusy(true)
    setDoneMsg('')
    setError(null)
    try {
      const r = await exportBackup()
      if (r.done) setDoneMsg(fmt(S.exportDone, { n: r.entryCount }))
      await refreshLastExport()
    } catch (e) {
      setError(toUiError(e, S.exportFailed))
    }
    setBusy(false)
  }

  async function onPickFile(e) {
    const file = e.target.files && e.target.files[0]
    e.target.value = '' // 让同一个文件可以再次选择
    if (!file) return
    setDoneMsg('')
    setError(null)
    setBusy(true)
    try {
      const parsed = parseBackup(await file.text())
      setPending(await planImport(parsed.data))
    } catch (err) {
      setError(toUiError(err, S.importFailed))
    }
    setBusy(false)
  }

  async function onConfirmImport() {
    const plan = pending
    setPending(null)
    setBusy(true)
    try {
      await applyImport(plan)
      onDataChanged?.()
      setDoneMsg(fmt(S.importDone, { added: plan.added, skipped: plan.skipped }))
    } catch (err) {
      setError(toUiError(err, S.importFailed))
    }
    setBusy(false)
  }

  async function onClearClick() {
    setDoneMsg('')
    setError(null)
    try {
      const counts = await getCounts()
      setClearing({ entries: counts.entries, books: counts.books })
    } catch (e) {
      setError(toUiError(e, S.clearFailed))
    }
  }

  async function onConfirmClear() {
    setClearing(null)
    setBusy(true)
    try {
      await clearAllData()
      onDataChanged?.()
      setDoneMsg(S.clearDone)
    } catch (e) {
      setError(toUiError(e, S.clearFailed))
    }
    setBusy(false)
  }

  return (
    <div class="overlay">
      <div class="header">
        <button class="icon-btn icon-btn--text" onClick={onClose}>
          {S.close}
        </button>
        <span class="header__title">{S.settingsTitle}</span>
        <span class="icon-btn" />
      </div>
      <div class="content content--settings">
        <ModelSettings />

        <PromptSettings />

        <div class="section-title">{S.sectionData}</div>
        <div class="group">
          <div class="row">
            <span class="row__main">
              <span>{S.exportRow}</span>
              <span class="row__sub">
                {lastExportAt === undefined
                  ? S.lastExport
                  : `${S.lastExport} · ${lastExportText(lastExportAt)}`}
              </span>
            </span>
            <button class="icon-btn icon-btn--text" disabled={busy} onClick={onExport}>
              {S.exportAction}
            </button>
          </div>
          <div class="row">
            <span>{S.importRow}</span>
            <button
              class="icon-btn icon-btn--text"
              disabled={busy}
              onClick={() => fileRef.current && fileRef.current.click()}
            >
              {S.importAction}
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={onPickFile}
          />
          <div class="row">
            <span>{S.clearRow}</span>
            <button class="icon-btn icon-btn--text" disabled={busy} onClick={onClearClick}>
              {S.clearAction}
            </button>
          </div>
        </div>
        {doneMsg && <div class="settings-msg" role="status">{doneMsg}</div>}
        <ErrorLine error={error} />

        <div class="section-title">{S.themeTitle}</div>
        <div class="group">
          <div class="row">
            <span>{S.themeRow}</span>
            <div class="opt-group" role="group" aria-label={S.themeTitle}>
              <button type="button" aria-pressed={themeMode === 'system'} onClick={async () => { try { await setSetting('theme', 'system'); applyTheme('system'); setThemeMode('system') } catch (e) { setError(toUiError(e, S.secretFailed)) } }}>{S.themeFollow}</button>
              <button type="button" aria-pressed={themeMode === 'light'} onClick={async () => { try { await setSetting('theme', 'light'); applyTheme('light'); setThemeMode('light') } catch (e) { setError(toUiError(e, S.secretFailed)) } }}>{S.themeLight}</button>
              <button type="button" aria-pressed={themeMode === 'dark'} onClick={async () => { try { await setSetting('theme', 'dark'); applyTheme('dark'); setThemeMode('dark') } catch (e) { setError(toUiError(e, S.secretFailed)) } }}>{S.themeDark}</button>
            </div>
          </div>
        </div>

        {nativeApp && (
          <div class="group group--spaced">
            <div class="row">
              <span>{S.updateRowLabel}</span>
              <button
                class="icon-btn icon-btn--text"
                disabled={update && (update.phase === 'checking' || update.phase === 'downloading')}
                onClick={onCheckUpdate}
              >
                {S.checkUpdate}
              </button>
            </div>
          </div>
        )}

        <div class="settings-meta">
          <span>{S.version} {nativeApp ? ((nativeVersion && nativeVersion.versionName) || VERSION) : VERSION}</span>
          <span>{S.dbVersion} v{storageInfo.dbVersion}</span>
          {!nativeApp && (
            <span>{S.persistence} {PERSIST_LABELS[storageInfo.persisted]}</span>
          )}
        </div>
      </div>

      {pending && (
        <Modal>
          <div class="dialog">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={() => setPending(null)}><CloseIcon /></button>
            <h2 class="dialog__title">{S.importConfirmTitle}</h2>
            <div class="dialog__line">
              {fmt(S.importSummary, { added: pending.added, skipped: pending.skipped })}
            </div>
            {pending.updated > 0 && (
              <div class="dialog__line">{fmt(S.importUpdated, { n: pending.updated })}</div>
            )}
            {pending.newBooks > 0 && (
              <div class="dialog__line">{fmt(S.importBooks, { n: pending.newBooks })}</div>
            )}
            <div class="dialog__line dialog__line--soft">{S.importKeep}</div>
            <div class="dialog__actions">
              <button class="icon-btn icon-btn--text" onClick={() => setPending(null)}>
                {S.importCancel}
              </button>
              <button class="icon-btn icon-btn--primary" onClick={onConfirmImport}>
                {S.importConfirm}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {clearing && (
        <ConfirmDialog
          steps={clearSteps(clearing)}
          onCancel={() => setClearing(null)}
          onConfirm={onConfirmClear}
        />
      )}

      {update && update.phase === 'checking' && (
        <Modal>
          <div class="dialog">
            <h2 class="dialog__title">{S.updateCheckingTitle}</h2>
            <div class="dialog__line dialog__line--soft">{S.updateCheckingLine}</div>
          </div>
        </Modal>
      )}

      {update && update.phase === 'latest' && (
        <Modal onClose={() => setUpdate(null)}>
          <div class="dialog">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={() => setUpdate(null)}><CloseIcon /></button>
            <h2 class="dialog__title">{S.updateLatestTitle}</h2>
            <div class="dialog__line">
              {fmt(S.updateLatestLine, { version: update.current.versionName || update.current.versionCode })}
            </div>
            <div class="dialog__actions">
              <button class="icon-btn icon-btn--primary" onClick={() => setUpdate(null)}>{S.updateOk}</button>
            </div>
          </div>
        </Modal>
      )}

      {update && update.phase === 'available' && (
        <Modal onClose={() => setUpdate(null)}>
          <div class="dialog">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={() => setUpdate(null)}><CloseIcon /></button>
            <h2 class="dialog__title">
              {fmt(S.updateFoundTitle, { version: update.latest.versionName || update.latest.versionCode })}
            </h2>
            <div class="dialog__line">
              {fmt(S.updateFoundLine, {
                current: update.current.versionName || update.current.versionCode,
                latest: update.latest.versionName || update.latest.versionCode,
              })}
            </div>
            {update.latest.notes && <div class="dialog__line dialog__line--soft">{update.latest.notes}</div>}
            <div class="dialog__actions">
              <button class="icon-btn icon-btn--text" onClick={() => setUpdate(null)}>{S.updateLater}</button>
              <button class="icon-btn icon-btn--primary" onClick={() => onStartUpdate(update.latest)}>{S.updateNow}</button>
            </div>
          </div>
        </Modal>
      )}

      {update && update.phase === 'downloading' && (
        <Modal>
          <div class="dialog">
            <h2 class="dialog__title">{S.updateDownloadingTitle}</h2>
            <div class="dialog__line">{fmt(S.updateDownloadingLine, { percent: update.percent })}</div>
          </div>
        </Modal>
      )}

      {update && update.phase === 'needPermission' && (
        <Modal>
          <div class="dialog">
            <h2 class="dialog__title">{S.updateNeedPermissionTitle}</h2>
            <div class="dialog__line">{S.updateNeedPermissionLine}</div>
            <div class="dialog__actions">
              <button class="icon-btn icon-btn--text" onClick={() => setUpdate(null)}>{S.updateLater}</button>
              <button class="icon-btn icon-btn--primary" onClick={() => onStartUpdate(update.latest)}>{S.updatePermissionRetry}</button>
            </div>
          </div>
        </Modal>
      )}

      {update && update.phase === 'installer' && (
        <Modal>
          <div class="dialog">
            <h2 class="dialog__title">{S.updateInstallerTitle}</h2>
            <div class="dialog__line">{S.updateInstallerLine}</div>
            <div class="dialog__actions">
              <button class="icon-btn icon-btn--primary" onClick={() => setUpdate(null)}>{S.updateOk}</button>
            </div>
          </div>
        </Modal>
      )}

      {update && update.phase === 'failed' && (
        <Modal onClose={() => setUpdate(null)}>
          <div class="dialog">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={() => setUpdate(null)}><CloseIcon /></button>
            <h2 class="dialog__title">{update.title}</h2>
            <div class="dialog__line">{update.message}</div>
            <div class="dialog__actions">
              <button class="icon-btn icon-btn--text" onClick={() => setUpdate(null)}>{S.close}</button>
              <button
                class="icon-btn icon-btn--primary"
                onClick={() => {
                  if (update.retry && update.retry.type === 'download') onStartUpdate(update.retry.latest)
                  else onCheckUpdate()
                }}
              >
                {S.updateRetry}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
