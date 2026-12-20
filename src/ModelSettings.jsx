import { useEffect, useState } from 'preact/hooks'
import { S } from './strings.js'
import {
  ACCESS_TOKEN_SECRET, SERVICES, getDefaultService, getModelName,
  keySecretName, setDefaultService,
} from './ai.js'
import { getSecret } from './storage.js'
import { SecretDialog } from './SecretDialog.jsx'
import { ModelPicker } from './ModelPicker.jsx'
import { ChevronIcon, KeyIcon, ModelIcon } from './Icons.jsx'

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
      <div class="group group--icons">
        {current && (
          <button type="button" class="row row--tap model-row" aria-label={S.modelChange}
            onClick={() => setPickerOpen(true)}>
            <span class="row__icon" aria-hidden="true"><ModelIcon /></span>
            <span class="model-row__main">
              <span class="model-row__provider">{current.name}</span>
              <span class="model-row__name">{current.model}</span>
              {!current.keyFilled && <span class="model-row__warn">{S.keyMissing}</span>}
            </span>
            <span class="model-row__state">{S.modelSelected}<ChevronIcon /></span>
          </button>
        )}
        <button type="button" class="row row--tap" onClick={() => setSecretOpen(true)}>
          <span class="row__icon" aria-hidden="true"><KeyIcon /></span>
          <span class="row__main"><span>{S.tokenRow}</span></span>
          <span class="row__value">{tokenFilled ? S.keyFilled : S.keyEmpty}<ChevronIcon /></span>
        </button>
      </div>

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