import { useEffect, useState } from 'preact/hooks'
import { S } from './strings.js'
import { ACCESS_TOKEN_SECRET, getDefaultService, getModelName } from './ai.js'
import { getSecret } from './storage.js'
import { SecretDialog } from './SecretDialog.jsx'
import { ModelPicker } from './ModelPicker.jsx'

export function ModelSettings() {
  const [selected,setSelected]=useState('gemini')
  const [name,setName]=useState('')
  const [tokenFilled,setTokenFilled]=useState(false)
  const [secretOpen,setSecretOpen]=useState(false)
  const [pickerOpen,setPickerOpen]=useState(false)
  async function load() {
    try {
      const id=await getDefaultService()
      setSelected(id)
      setName(await getModelName(id))
      setTokenFilled(Boolean(await getSecret(ACCESS_TOKEN_SECRET)))
    } catch(_) {}
  }
  useEffect(()=>{load()},[])
  return <>
    <div class="section-title">{S.sectionModel}</div>
    <div class="model-current">
      <div class="model-current__info">
        <div class="model-current__provider">{S.modelSelected} · {selected==='glm'?'GLM':selected==='gemini'?'Gemini':selected==='deepseek'?'DeepSeek':'豆包'}</div>
        <div class="model-current__name">{name}</div>
      </div>
      <button type="button" class="icon-btn icon-btn--text" onClick={()=>setPickerOpen(true)}>{S.modelChange}</button>
    </div>
    <div class="section-title">{S.sectionProxy}</div>
    <button type="button" class="row row--tap model-token-row" onClick={()=>setSecretOpen(true)}>
      <span>{S.tokenRow}</span><span class="row__status">{tokenFilled?S.keyFilled:S.keyEmpty}　›</span>
    </button>
    {pickerOpen && <ModelPicker selectedId={selected} onSelect={async id=>{setSelected(id);setName(await getModelName(id));return true}} onClose={()=>{setPickerOpen(false);load()}}/>}
    {secretOpen && <SecretDialog label={S.tokenLabel} secretName={ACCESS_TOKEN_SECRET} onChanged={()=>getSecret(ACCESS_TOKEN_SECRET).then(v=>setTokenFilled(Boolean(v)))} onClose={()=>setSecretOpen(false)}/>}
  </>
}
