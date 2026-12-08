import { useEffect, useState } from 'preact/hooks'
import { DEFAULT_FIRST_TURN_PROMPT, getFirstTurnPrompt, getPersonalPrompt, setFirstTurnPrompt, setPersonalPrompt } from './ai.js'
import { S } from './strings.js'

export function PromptSettings() {
  const [first,setFirst]=useState('')
  const [personal,setPersonal]=useState('')
  const [loaded,setLoaded]=useState(false)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')

  useEffect(()=>{
    Promise.all([getFirstTurnPrompt(),getPersonalPrompt()]).then(([a,b])=>{
      setFirst(a); setPersonal(b); setLoaded(true)
    }).catch(()=>setMessage(S.promptLoadFailed))
  },[])

  async function save() {
    setBusy(true); setMessage('')
    try {
      await Promise.all([setFirstTurnPrompt(first),setPersonalPrompt(personal)])
      setMessage(S.promptSaved)
    } catch(_) {
      setMessage(S.promptSaveFailed)
    } finally { setBusy(false) }
  }

  return (
    <section class="prompt-settings">
      <div class="section-title">{S.sectionPrompts}</div>
      <label class="prompt-settings__label" for="first-turn-prompt">{S.firstTurnPromptLabel}</label>
      <div class="prompt-settings__note">{S.firstTurnPromptNote}</div>
      <textarea id="first-turn-prompt" class="prompt-settings__field" rows={9}
        value={first} disabled={!loaded||busy}
        onInput={(e)=>setFirst(e.currentTarget.value)} />
      <button type="button" class="icon-btn icon-btn--text" disabled={!loaded||busy} onClick={()=>setFirst(DEFAULT_FIRST_TURN_PROMPT)}>{S.restoreDefault}</button>
      <label class="prompt-settings__label" for="personal-prompt">{S.personalPromptLabel}</label>
      <div class="prompt-settings__note">{S.personalPromptNote}</div>
      <textarea id="personal-prompt" class="prompt-settings__field" rows={6}
        value={personal} disabled={!loaded||busy}
        onInput={(e)=>setPersonal(e.currentTarget.value)} />
      <div class="prompt-settings__footer">
        <span class="prompt-settings__message">{message}</span>
        <button class="icon-btn icon-btn--primary" type="button"
          disabled={!loaded||busy} onClick={save}>{busy?S.saving:S.save}</button>
      </div>
    </section>
  )
}
