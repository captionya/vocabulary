import { useEffect, useState } from 'preact/hooks'
import { S } from './strings.js'
import {
  ACCESS_TOKEN_SECRET, SERVICES, getDefaultService, getModelName,
  keySecretName, setDefaultService,
} from './ai.js'
import { getSecret } from './storage.js'
import { SecretDialog } from './SecretDialog.jsx'
import { ModelPicker } from './ModelPicker.jsx'

export function ModelSettings() {
  const [current, setCurrent] = useState(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [tokenFilled, setTokenFilled] = useState(false)
  const [secretOpen, setSecretOpen] = useState(false)

  async function load() {
    try {
      const id = await getDefaultService()
      const service = SERVICES.find((item) => item.id === id)
      const [model, key] = await Promise.all([getModelName(id), getSecret(keySecretName(id))])
      setCurrent({ id, name: service?.name || id, model, keyFilled: Boolean(key) })
      setTokenFilled(Boolean(await getSecret(ACCESS_TOKEN_SECRET)))
    } catch (_) {}
  }

  useEffect(() => { load() }, [])

  return (
    <>
      <div class="section-title">{S.sectionModel}</div>
      {current && (
        <button type="button" class="model-card" aria-label={S.modelChange}
          onClick={() => setPickerOpen(true)}>
          <span class="model-card__main">
            <span class="model-card__provider">{current.name}</span>
            <span class="model-card__name">{current.model}</span>
            {!current.keyFilled && <span class="model-card__warn">{S.keyMissing}</span>}
          </span>
          <span class="model-card__state">
            {S.modelSelected}
            <span aria-hidden="true">›</span>
          </span>
        </button>
      )}

      <div class="section-title">{S.sectionProxy}</div>
      <button type="button" class="row row--tap model-token-row" onClick={() => setSecretOpen(true)}>
        <span>{S.tokenRow}</span>
        <span class="row__status">{tokenFilled ? S.keyFilled : S.keyEmpty}　›</span>
      </button>

      {pickerOpen && (
        <ModelPicker
          selectedId={current?.id}
          actionLabel={S.modelUse}
          onSelect={async (id) => { await setDefaultService(id); await load(); return true }}
          onClose={() => { setPickerOpen(false); load() }}
        />
      )}

      {secretOpen && (
        <SecretDialog
          label={S.tokenLabel}
          secretName={ACCESS_TOKEN_SECRET}
          onChanged={() => getSecret(ACCESS_TOKEN_SECRET).then((v) => setTokenFilled(Boolean(v)))}
          onClose={() => setSecretOpen(false)} />
      )}
    </>
  )
}
