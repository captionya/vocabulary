import { useEffect, useState } from 'preact/hooks'
import { S } from './strings.js'
import { ACCESS_TOKEN_SECRET, SERVICES, getDefaultService, getModelName, keySecretName, setDefaultService } from './ai.js'
import { getSecret } from './storage.js'
import { SecretDialog } from './SecretDialog.jsx'
import { ModelPicker } from './ModelPicker.jsx'

export function ModelSettings() {
  const [rows,setRows]=useState([])
  const [selected,setSelected]=useState(null)
  const [tokenFilled,setTokenFilled]=useState(false)
  const [secretOpen,setSecretOpen]=useState(false)

  async function load() {
    try {
      const [defaultId,models] = await Promise.all([
        getDefaultService(),
        Promise.all(SERVICES.map(async (service) => {
          const [name,secret] = await Promise.all([
            getModelName(service.id),
            getSecret(keySecretName(service.id)),
          ])
          return { id:service.id, name:service.name, model:name, keyFilled:Boolean(secret) }
        })),
      ])
      setRows(models.map((row) => ({ ...row, isDefault:row.id===defaultId })))
      setTokenFilled(Boolean(await getSecret(ACCESS_TOKEN_SECRET)))
    } catch(_) {}
  }

  useEffect(()=>{load()},[])

  async function chooseDefault(id) {
    try {
      await setDefaultService(id)
      await load()
    } catch(_) {}
  }

  return <>
    <div class="section-title">{S.sectionModel}</div>
    <div class="model-settings__list">
      {rows.map((row) => (
        <div class="row model-settings__row" key={row.id}>
          <div class="model-current__info" role="button" tabindex="0" onClick={()=>setSelected(row.id)}
            onKeyDown={(event)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setSelected(row.id)}}}>
            <div class="model-current__provider">{row.name}</div>
            <div class="model-current__name">{row.model}</div>
            <div class="row__status">{row.keyFilled?S.keyFilled:S.keyEmpty}</div>
          </div>
          <label class="model-settings__default" onClick={(event)=>event.stopPropagation()}>
            <span>{S.modelDefault}</span>
            <input type="radio" name="default-model" checked={row.isDefault} onChange={()=>chooseDefault(row.id)} />
          </label>
        </div>
      ))}
    </div>
    <div class="section-title">{S.sectionProxy}</div>
    <button type="button" class="row row--tap model-token-row" onClick={()=>setSecretOpen(true)}>
      <span>{S.tokenRow}</span><span class="row__status">{tokenFilled?S.keyFilled:S.keyEmpty}　›</span>
    </button>
    {selected && <ModelPicker selectedId={selected} applyDefault={false}
      onSelect={async()=>{await load();return true}}
      onClose={()=>{setSelected(null);load()}} />}
    {secretOpen && <SecretDialog label={S.tokenLabel} secretName={ACCESS_TOKEN_SECRET} onChanged={()=>getSecret(ACCESS_TOKEN_SECRET).then(v=>setTokenFilled(Boolean(v)))} onClose={()=>setSecretOpen(false)}/>}
  </>
}
