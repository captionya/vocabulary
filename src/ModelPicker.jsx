import { useEffect, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { SERVICES, getModelName, setModelName, setDefaultService, keySecretName, testConnection, getService } from './ai.js'
import { getSecret } from './storage.js'
import { SecretDialog } from './SecretDialog.jsx'
import { ErrorLine } from './Dialog.jsx'
import { toUiError } from './uiError.js'
import { Modal } from './Modal.jsx'

export function ModelPicker({ selectedId, onSelect, onClose, applyDefault = true }) {
  const [id,setId]=useState(selectedId || 'gemini')
  const [name,setName]=useState('')
  const [filled,setFilled]=useState(false)
  const [secret,setSecret]=useState(null)
  const [test,setTest]=useState(null)
  const [error,setError]=useState(null)
  const [busy,setBusy]=useState(false)
  async function load(next=id) {
    try {
      setName(await getModelName(next))
      setFilled(Boolean(await getSecret(keySecretName(next))))
    } catch(e) { setError(toUiError(e,S.secretFailed)) }
  }
  useEffect(()=>{load(id)},[id])
  async function choose() {
    setBusy(true); setError(null)
    try {
      await setModelName(id,name)
      const accepted=await onSelect(id)
      if(accepted===false) { setBusy(false); return }
      if (applyDefault) await setDefaultService(id)
      onClose()
    } catch(e) { setError(toUiError(e,S.testFailed)) }
    setBusy(false)
  }
  async function testNow() {
    setBusy(true); setTest({state:'testing'}); setError(null)
    try { await setModelName(id,name); await testConnection(id); setTest({state:'ok'}) }
    catch(e) { setTest({state:'fail'}); setError(toUiError(e,S.testFailed)) }
    setBusy(false)
  }
  return <Modal onClose={onClose}>
    <section class="dialog model-picker" role="dialog" aria-modal="true" aria-labelledby="model-picker-title">
      <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={onClose}>×</button>
      <div class="model-picker__eyebrow">{S.modelSettingsEyebrow}</div>
      <h2 class="dialog__title" id="model-picker-title">{S.modelPickerTitle}</h2>
      <div class="model-picker__services">
        {SERVICES.map(s=><button type="button" key={s.id} class={id===s.id?'model-picker__service is-active':'model-picker__service'} aria-pressed={id===s.id} onClick={()=>{setId(s.id);setTest(null);setError(null)}}>{s.name}</button>)}
      </div>
      <label class="model-picker__label" for="model-id-input">{S.modelName}</label>
      <input id="model-id-input" class="field field--block model-picker__input" value={name} onInput={e=>setName(e.currentTarget.value)} autocomplete="off" autocapitalize="off" spellcheck={false}/>
      <button type="button" class="model-picker__key" onClick={()=>setSecret({kind:'key',id})}>
        <span>{S.keyRow}</span><span>{filled?S.keyFilled:S.keyEmpty}　›</span>
      </button>
      {test?.state==='ok' && <div class="model-picker__success">{S.testOk}</div>}
      <ErrorLine error={error}/>
      <div class="model-picker__footer">
        <button type="button" class="icon-btn icon-btn--text" disabled={busy} onClick={testNow}>{busy&&test?.state==='testing'?S.testing:S.testConnection}</button>
        <button type="button" class="icon-btn icon-btn--primary" disabled={busy||!name.trim()} onClick={choose}>{applyDefault ? S.modelSelect : S.modelUse}</button>
      </div>
      {secret && <SecretDialog key={secret.id} label={fmt(S.keyLabel,{name:getService(secret.id).name})} secretName={keySecretName(secret.id)} testServiceId={secret.id} onChanged={()=>load(id)} onClose={()=>setSecret(null)}/>}
    </section>
  </Modal>
}
