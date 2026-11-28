import { useEffect, useRef, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { getSetting, storageInfo } from './storage.js'
import { runSelfCheck } from './selfCheck.js'
import {
  BackupError,
  applyImport,
  daysSince,
  exportBackup,
  getCounts,
  parseBackup,
  planImport,
} from './backup.js'
import {
  cleanupTestData,
  deleteOneTestEntry,
  exportDoctoredBackup,
  generateTestData,
  isPreviewHost,
  simulateUpgrade,
} from './devTools.js'
import './backup.css'

/* global __APP_VERSION__ */
/** @type {string} 构建时由 vite.config.js 注入 */
const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev'

const PERSIST_LABELS = {
  granted: S.persistGranted,
  denied: S.persistDenied,
  unsupported: S.persistUnsupported,
  unknown: S.persistUnknown,
}

const KIND_TEXT = {
  invalid: S.importInvalid,
  noVersion: S.importNoVersion,
  tooNew: S.importTooNew,
  migration: S.importMigrationFailed,
}

/** 错误统一显示：一句话点明原因，加可展开的详情（硬规则 8） */
function toUiError(e, fallback) {
  if (e instanceof BackupError) return { text: KIND_TEXT[e.kind] || fallback, detail: e.detail }
  return { text: fallback, detail: `${(e && e.name) || 'Error'}: ${(e && e.message) || String(e)}` }
}

function ErrorLine({ error }) {
  if (!error) return null
  return (
    <div class="block">
      <div>{error.text}</div>
      {error.detail && (
        <details class="detail">
          <summary>{S.showDetail}</summary>
          <pre>{error.detail}</pre>
        </details>
      )}
    </div>
  )
}

function lastExportText(timestamp) {
  if (!timestamp) return S.lastExportNever
  const days = daysSince(timestamp)
  return days === 0 ? S.lastExportToday : fmt(S.lastExportDays, { n: days })
}

/** 设置页 */
export function Settings({ onClose }) {
  const [taps, setTaps] = useState(0)
  const [checking, setChecking] = useState(false)
  const [results, setResults] = useState(null)
  const devVisible = taps >= 7

  const [lastExportAt, setLastExportAt] = useState(undefined)
  const [busy, setBusy] = useState(false)
  const [doneMsg, setDoneMsg] = useState('')
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(null) // 等待用户确认的导入计划
  const [counts, setCounts] = useState(null)
  const [devMsg, setDevMsg] = useState('')
  const fileRef = useRef(null)

  async function refreshLastExport() {
    try {
      setLastExportAt((await getSetting('lastExportAt')) || null)
    } catch (_) {
      setLastExportAt(null)
    }
  }

  async function refreshCounts() {
    try {
      setCounts(await getCounts())
    } catch (_) {
      setCounts(null)
    }
  }

  useEffect(() => {
    refreshLastExport()
  }, [])

  useEffect(() => {
    if (devVisible) refreshCounts()
  }, [devVisible])

  async function onSelfCheck() {
    setChecking(true)
    setResults(null)
    try {
      setResults(await runSelfCheck())
    } catch (e) {
      setResults([{ name: S.devSelfCheck, ok: false, detail: String((e && e.message) || e) }])
    }
    setChecking(false)
    refreshCounts()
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
      setDoneMsg(fmt(S.importDone, { added: plan.added, skipped: plan.skipped }))
    } catch (err) {
      setError(toUiError(err, S.importFailed))
    }
    setBusy(false)
    refreshCounts()
  }

  async function devRun(fn) {
    setDevMsg('')
    try {
      setDevMsg(await fn())
    } catch (e) {
      setDevMsg(`${S.devFail}：${(e && e.message) || e}`)
    }
    refreshCounts()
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
      <div class="content">
        <div class="row" onClick={() => setTaps(taps + 1)}>
          <span>{S.version}</span>
          <span class="row__value">{VERSION}</span>
        </div>
        <div class="row">
          <span>{S.dbVersion}</span>
          <span class="row__value">{storageInfo.dbVersion}</span>
        </div>
        <div class="row">
          <span>{S.persistence}</span>
          <span class="row__value">{PERSIST_LABELS[storageInfo.persisted]}</span>
        </div>

        <div class="row">
          <span>{S.lastExport}</span>
          <span class="row__value">
            {lastExportAt === undefined ? '' : lastExportText(lastExportAt)}
          </span>
        </div>
        <div class="row">
          <span>{S.exportRow}</span>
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
        {doneMsg && <div class="block block--soft">{doneMsg}</div>}
        <ErrorLine error={error} />

        {devVisible && (
          <>
            <div class="row">
              <span>{S.devSelfCheck}</span>
              <button class="icon-btn icon-btn--text" disabled={checking} onClick={onSelfCheck}>
                {checking ? S.devRunning : S.devSelfCheck}
              </button>
            </div>
            {results &&
              results.map((r) => (
                <div class="row" key={r.name}>
                  <span>
                    {r.name}
                    {r.detail ? `（${r.detail}）` : ''}
                  </span>
                  <span class="row__value">{r.ok ? S.devPass : S.devFail}</span>
                </div>
              ))}

            <div class="block">
              <div>{S.devCounts}</div>
              <div class="block--soft">{counts ? fmt(S.devCountsValue, counts) : '—'}</div>
            </div>
            <div class="row">
              <span>{S.devGen}</span>
              <button class="icon-btn icon-btn--text" onClick={() => devRun(generateTestData)}>
                {S.devGen}
              </button>
            </div>
            <div class="row">
              <span>{S.devDelOne}</span>
              <button class="icon-btn icon-btn--text" onClick={() => devRun(deleteOneTestEntry)}>
                {S.devDelOne}
              </button>
            </div>
            <div class="row">
              <span>{S.devDoctored}</span>
              <button class="icon-btn icon-btn--text" onClick={() => devRun(exportDoctoredBackup)}>
                {S.devDoctored}
              </button>
            </div>
            <div class="row">
              <span>{S.devClean}</span>
              <button class="icon-btn icon-btn--text" onClick={() => devRun(cleanupTestData)}>
                {S.devClean}
              </button>
            </div>
            <div class="row">
              <span>{S.devSim}</span>
              <button
                class="icon-btn icon-btn--text"
                disabled={!isPreviewHost()}
                onClick={() => devRun(simulateUpgrade)}
              >
                {isPreviewHost() ? S.devSim : S.devSimOnlyPreview}
              </button>
            </div>
            <div class="block block--soft">{S.devSimNote}</div>
            {devMsg && <div class="block">{devMsg}</div>}
          </>
        )}
      </div>

      {pending && (
        <div class="dialog-mask">
          <div class="dialog">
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
        </div>
      )}
    </div>
  )
}
