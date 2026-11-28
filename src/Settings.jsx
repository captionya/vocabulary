import { useState } from 'preact/hooks'
import { S } from './strings.js'
import { storageInfo } from './storage.js'
import { runSelfCheck } from './selfCheck.js'

/* global __APP_VERSION__ */
/** @type {string} 构建时由 vite.config.js 注入 */
const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev'

const PERSIST_LABELS = {
  granted: S.persistGranted,
  denied: S.persistDenied,
  unsupported: S.persistUnsupported,
  unknown: S.persistUnknown,
}

/** 设置页 */
export function Settings({ onClose }) {
  const [taps, setTaps] = useState(0)
  const [checking, setChecking] = useState(false)
  const [results, setResults] = useState(null)
  const devVisible = taps >= 7

  async function onSelfCheck() {
    setChecking(true)
    setResults(null)
    try {
      setResults(await runSelfCheck())
    } catch (e) {
      setResults([{ name: S.devSelfCheck, ok: false, detail: String((e && e.message) || e) }])
    }
    setChecking(false)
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
          </>
        )}
      </div>
    </div>
  )
}
