import { useEffect, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import {
  ACCESS_TOKEN_SECRET,
  SERVICES,
  getDefaultService,
  getModelName,
  getService,
  keySecretName,
  setDefaultService,
  setModelName,
  testConnection,
} from './ai.js'
import { getSecret } from './storage.js'
import { SecretDialog } from './SecretDialog.jsx'
import { ErrorLine } from './Dialog.jsx'
import { toUiError } from './uiError.js'

function statusText(t) {
  if (!t) return ''
  if (t.state === 'testing') return S.testing
  if (t.state === 'ok') return S.testOk
  return ''
}

/** 设置页的"模型"和"代理"两个分区 */
export function ModelSettings() {
  const [defaultId, setDefaultId] = useState(null)
  /** 服务编号 → 型号名（输入框里的内容） */
  const [names, setNames] = useState({})
  /** 服务编号或 'token' → 是否已填写 */
  const [filled, setFilled] = useState({})
  /** 服务编号 → { state: 'testing'|'ok'|'fail', error? } */
  const [tests, setTests] = useState({})
  /** null | { kind: 'key', id } | { kind: 'token' } */
  const [dialog, setDialog] = useState(null)

  async function load() {
    try {
      const n = {}
      const f = {}
      for (const s of SERVICES) {
        n[s.id] = await getModelName(s.id)
        f[s.id] = Boolean(await getSecret(keySecretName(s.id)))
      }
      f.token = Boolean(await getSecret(ACCESS_TOKEN_SECRET))
      setDefaultId(await getDefaultService())
      setNames(n)
      setFilled(f)
    } catch (_) {
      /* 读不出来就显示空状态 */
    }
  }

  useEffect(() => {
    load()
  }, [])

  const setTest = (id, value) => setTests((t) => ({ ...t, [id]: value }))

  async function commitName(id) {
    const saved = await setModelName(id, names[id])
    setNames((n) => ({ ...n, [id]: saved }))
  }

  async function onNameChange(id) {
    await commitName(id)
    setTest(id, null)
  }

  async function selectDefault(id) {
    await setDefaultService(id)
    setDefaultId(id)
  }

  async function runTest(id) {
    if (!filled[id]) {
      setDialog({ kind: 'key', id }) // 没填密钥：不报错，引导去填
      return
    }
    await commitName(id)
    setTest(id, { state: 'testing' })
    try {
      await testConnection(id)
      setTest(id, { state: 'ok' })
    } catch (e) {
      setTest(id, { state: 'fail', error: toUiError(e, S.testFailed) })
    }
  }

  function onSecretChanged() {
    setTests({})
    load()
  }

  return (
    <>
      <div class="section-title">{S.sectionModel}</div>
      {SERVICES.map((s) => {
        const t = tests[s.id]
        return (
          <div key={s.id}>
            <div class="row">
              <span>{s.name}</span>
              {defaultId === s.id ? (
                <span class="row__status row__status--primary">{S.modelDefault}</span>
              ) : (
                <button class="icon-btn icon-btn--text" onClick={() => selectDefault(s.id)}>
                  {S.modelSetDefault}
                </button>
              )}
            </div>
            <div class="row">
              <span>{S.modelName}</span>
              <input
                class="field"
                type="text"
                value={names[s.id] || ''}
                autocomplete="off"
                autocapitalize="off"
                spellcheck={false}
                onInput={(e) => {
                  const v = e.currentTarget.value
                  setNames((n) => ({ ...n, [s.id]: v }))
                }}
                onChange={() => onNameChange(s.id)}
              />
            </div>
            <div class="row row--tap" onClick={() => setDialog({ kind: 'key', id: s.id })}>
              <span>{S.keyRow}</span>
              <span class="row__status">{filled[s.id] ? S.keyFilled : S.keyEmpty}</span>
            </div>
            <div class="row">
              <span class="row__status">{statusText(t)}</span>
              <button
                class="icon-btn icon-btn--text"
                disabled={t && t.state === 'testing'}
                onClick={() => runTest(s.id)}
              >
                {S.testConnection}
              </button>
            </div>
            {t && t.state === 'fail' && <ErrorLine error={t.error} />}
          </div>
        )
      })}

      <div class="section-title">{S.sectionProxy}</div>
      <div class="row row--tap" onClick={() => setDialog({ kind: 'token' })}>
        <span>{S.tokenRow}</span>
        <span class="row__status">{filled.token ? S.keyFilled : S.keyEmpty}</span>
      </div>

      {dialog && (
        <SecretDialog
          key={dialog.kind + (dialog.id || '')}
          label={
            dialog.kind === 'key'
              ? fmt(S.keyLabel, { name: getService(dialog.id).name })
              : S.tokenLabel
          }
          secretName={dialog.kind === 'key' ? keySecretName(dialog.id) : ACCESS_TOKEN_SECRET}
          testServiceId={dialog.kind === 'key' ? dialog.id : null}
          onChanged={onSecretChanged}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  )
}
