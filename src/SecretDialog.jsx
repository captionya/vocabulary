import { useEffect, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { deleteSecret, getSecret, setSecret } from './storage.js'
import { testConnection } from './ai.js'
import { ConfirmDialog, ErrorLine } from './Dialog.jsx'
import { toUiError } from './uiError.js'
import { Modal } from './Modal.jsx'
import { CloseIcon } from './Icons.jsx'

/** 只显示最后 4 位 */
function maskSecret(value) {
  return value.length > 8 ? `••••${value.slice(-4)}` : '••••'
}

function replaceSteps(label, tail) {
  return [
    {
      title: fmt(S.secretReplaceTitle, { label }),
      lines: [fmt(S.secretReplaceLine, { label, tail })],
      softLines: [S.secretReplaceSoft],
    },
    {
      title: S.confirmAgain,
      lines: [fmt(S.secretReplaceAgain, { label })],
    },
  ]
}

function deleteSteps(label, tail) {
  return [
    {
      title: fmt(S.secretDeleteTitle, { label }),
      lines: [fmt(S.secretDeleteLine, { label, tail })],
    },
    {
      title: S.confirmAgain,
      lines: [S.secretDeleteAgain],
      confirmText: S.secretDelete,
    },
  ]
}

/**
 * 密钥或访问口令的窗口：查看（只显示最后几位）、填写、更换、删除。
 * 模型 key 窗口传 testServiceId，会多一个"测试连接"。
 * @param {{
 *   label: string,
 *   secretName: string,
 *   testServiceId?: string|null,
 *   onChanged: () => void,
 *   onClose: () => void,
 * }} props
 */
export function SecretDialog({ label, secretName, testServiceId, onChanged, onClose }) {
  /** undefined = 读取中，null = 还没有 */
  const [current, setCurrent] = useState(undefined)
  const [mode, setMode] = useState('view')
  const [value, setValue] = useState('')
  const [confirm, setConfirm] = useState(null) // null | 'replace' | 'delete'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [test, setTest] = useState(null)

  useEffect(() => {
    getSecret(secretName)
      .then((v) => {
        setCurrent(v || null)
        setMode(v ? 'view' : 'input')
      })
      .catch((e) => setError(toUiError(e, S.secretFailed)))
  }, [secretName])

  async function save() {
    const v = value.trim()
    if (!v) return
    setBusy(true)
    setError(null)
    setTest(null)
    try {
      await setSecret(secretName, v)
      setCurrent(v)
      setValue('')
      setMode('view')
      onChanged()
    } catch (e) {
      setError(toUiError(e, S.secretFailed))
    }
    setBusy(false)
  }

  async function remove() {
    setConfirm(null)
    try {
      await deleteSecret(secretName)
      onChanged()
      onClose()
    } catch (e) {
      setError(toUiError(e, S.secretFailed))
    }
  }

  async function runTest() {
    setTest({ state: 'testing' })
    try {
      await testConnection(testServiceId)
      setTest({ state: 'ok' })
    } catch (e) {
      setTest({ state: 'fail', error: toUiError(e, S.testFailed) })
    }
  }

  function cancelInput() {
    setError(null)
    setValue('')
    if (current) setMode('view')
    else onClose()
  }

  const testing = test && test.state === 'testing'
  const tail = current ? maskSecret(current) : ''

  return (
    <>
      <Modal>
        <div class="dialog">
          <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={onClose}><CloseIcon /></button>
          <h2 class="dialog__title">{label}</h2>

          {current !== undefined && mode === 'view' && (
            <>
              <div class="dialog__line">{fmt(S.secretCurrent, { tail })}</div>
              {test && test.state === 'testing' && (
                <div class="dialog__line dialog__line--soft">{S.testing}</div>
              )}
              {test && test.state === 'ok' && (
                <div class="dialog__line dialog__line--soft">{S.testOk}</div>
              )}
              {test && test.state === 'fail' && <ErrorLine error={test.error} />}
              <ErrorLine error={error} />
              <div class="dialog__actions">
                {testServiceId && (
                  <button class="icon-btn icon-btn--text" disabled={testing} onClick={runTest}>
                    {S.testConnection}
                  </button>
                )}
                <button class="icon-btn icon-btn--text" onClick={() => setConfirm('replace')}>
                  {S.secretReplace}
                </button>
                <button class="icon-btn icon-btn--text" onClick={() => setConfirm('delete')}>
                  {S.secretDelete}
                </button>
                <button class="icon-btn icon-btn--primary" onClick={onClose}>
                  {S.close}
                </button>
              </div>
            </>
          )}

          {current !== undefined && mode === 'input' && (
            <>
              <input
                class="field field--block field--secret"
                type="text"
                value={value}
                placeholder={S.secretPlaceholder}
                autocomplete="off"
                autocapitalize="off"
                spellcheck={false}
                onInput={(e) => setValue(e.currentTarget.value)}
              />
              <ErrorLine error={error} />
              <div class="dialog__actions">
                <button class="icon-btn icon-btn--text" onClick={cancelInput}>
                  {S.cancel}
                </button>
                <button
                  class="icon-btn icon-btn--primary"
                  disabled={busy || !value.trim()}
                  onClick={save}
                >
                  {S.secretSave}
                </button>
              </div>
            </>
          )}

          {current === undefined && (
            <>
              <ErrorLine error={error} />
              <div class="dialog__actions">
                <button class="icon-btn icon-btn--primary" onClick={onClose}>
                  {S.close}
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {confirm === 'replace' && (
        <ConfirmDialog
          steps={replaceSteps(label, tail)}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null)
            setMode('input')
          }}
        />
      )}
      {confirm === 'delete' && (
        <ConfirmDialog
          steps={deleteSteps(label, tail)}
          onCancel={() => setConfirm(null)}
          onConfirm={remove}
        />
      )}
    </>
  )
}
