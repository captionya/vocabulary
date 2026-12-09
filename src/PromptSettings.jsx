import { useEffect, useRef, useState } from 'preact/hooks'
import {
  DEFAULT_FIRST_TURN_PROMPT, getFirstTurnPrompt, getPersonalPrompt,
  setFirstTurnPrompt, setPersonalPrompt,
} from './ai.js'
import { S } from './strings.js'

function usePromptBlock(loadValue, saveValue) {
  const [value, setValue] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const timeoutRef = useRef(null)

  useEffect(() => {
    loadValue().then((v) => { setValue(v); setLoaded(true) }).catch(() => setMessage(S.promptLoadFailed))
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    }
  }, [])

  async function save() {
    setBusy(true)
    setMessage('')
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    try {
      await saveValue(value)
      setMessage(S.promptSaved)
      timeoutRef.current = window.setTimeout(() => {
        setMessage((current) => (current === S.promptSaved ? '' : current))
        timeoutRef.current = null
      }, 1600)
    } catch (_) {
      setMessage(S.promptSaveFailed)
    } finally {
      setBusy(false)
    }
  }

  return { value, setValue, loaded, busy, message, save }
}

export function PromptSettings() {
  const first = usePromptBlock(getFirstTurnPrompt, setFirstTurnPrompt)
  const personal = usePromptBlock(getPersonalPrompt, setPersonalPrompt)

  return (
    <section class="prompt-settings">
      <div class="section-title">{S.sectionPrompts}</div>

      <div class="prompt-block">
        <label class="prompt-block__label" for="first-turn-prompt">{S.firstTurnPromptLabel}</label>
        <div class="prompt-block__note">{S.firstTurnPromptNote}</div>
        <textarea id="first-turn-prompt" class="prompt-block__field" rows={9}
          value={first.value} disabled={!first.loaded || first.busy}
          onInput={(e) => first.setValue(e.currentTarget.value)} />
        <div class="prompt-block__foot">
          <button type="button" class="icon-btn icon-btn--text"
            disabled={!first.loaded || first.busy}
            onClick={() => first.setValue(DEFAULT_FIRST_TURN_PROMPT)}>{S.restoreDefault}</button>
          <span class="prompt-block__msg">{first.message}</span>
          <button class="icon-btn icon-btn--primary" type="button"
            disabled={!first.loaded || first.busy} onClick={first.save}>
            {first.busy ? S.saving : S.save}
          </button>
        </div>
      </div>

      <div class="prompt-block">
        <label class="prompt-block__label" for="personal-prompt">{S.personalPromptLabel}</label>
        <div class="prompt-block__note">{S.personalPromptNote}</div>
        <textarea id="personal-prompt" class="prompt-block__field" rows={6}
          value={personal.value} disabled={!personal.loaded || personal.busy}
          onInput={(e) => personal.setValue(e.currentTarget.value)} />
        <div class="prompt-block__foot">
          <button type="button" class="icon-btn icon-btn--text"
            disabled={!personal.loaded || personal.busy}
            onClick={() => personal.setValue('')}>{S.promptClear}</button>
          <span class="prompt-block__msg">{personal.message}</span>
          <button class="icon-btn icon-btn--primary" type="button"
            disabled={!personal.loaded || personal.busy} onClick={personal.save}>
            {personal.busy ? S.saving : S.save}
          </button>
        </div>
      </div>
    </section>
  )
}
