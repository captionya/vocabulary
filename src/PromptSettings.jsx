import { useEffect, useState } from 'preact/hooks'
import {
  DEFAULT_FIRST_TURN_PROMPT, getFirstTurnPrompt, getPersonalPrompt,
  setFirstTurnPrompt, setPersonalPrompt,
} from './ai.js'
import { S } from './strings.js'
import { Modal } from './Modal.jsx'
import { ChevronIcon, CloseIcon, PromptIcon, UserPromptIcon } from './Icons.jsx'

const trimEq = (a, b) => String(a || '').trim() === String(b || '').trim()

function firstTurnStatus(value) {
  if (!String(value || '').trim()) return S.promptEmpty
  return trimEq(value, DEFAULT_FIRST_TURN_PROMPT) ? S.promptDefault : S.promptCustom
}

function personalStatus(value) {
  return String(value || '').trim() ? S.promptFilled : S.promptEmpty
}

/**
 * 提示词编辑：整屏弹窗里放一个大输入框，保存即收起；
 * 设置首页只留两行入口，不再让两个大文本框堵住页面滚动。
 */
function PromptEditor({ isFirst, initial, onSave, onClose }) {
  const [draft, setDraft] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmClose, setConfirmClose] = useState(false)
  const label = isFirst ? S.firstTurnPromptLabel : S.personalPromptLabel
  const note = isFirst ? S.firstTurnPromptNote : S.personalPromptNote
  const resetLabel = isFirst ? S.restoreDefault : S.promptClear
  const resetValue = isFirst ? DEFAULT_FIRST_TURN_PROMPT : ''
  const dirty = draft !== initial

  function requestClose() {
    if (dirty) setConfirmClose(true)
    else onClose()
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      await onSave(draft)
      onClose()
    } catch (_) {
      setError(S.promptSaveFailed)
    }
    setBusy(false)
  }

  return (
    <>
      <Modal onClose={requestClose}>
        <section class="dialog prompt-editor" role="dialog" aria-modal="true" aria-labelledby="prompt-editor-title">
          <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={requestClose}><CloseIcon /></button>
          <h2 class="dialog__title" id="prompt-editor-title">{label}</h2>
          <div class="prompt-editor__note">{note}</div>
          <textarea
            class="prompt-editor__input"
            aria-label={label}
            value={draft}
            placeholder={isFirst ? '' : S.personalPromptPlaceholder}
            disabled={busy}
            spellcheck={false}
            autocomplete="off"
            autocapitalize="off"
            onInput={(e) => { setDraft(e.currentTarget.value); if (error) setError('') }}
          />
          {error && <div class="prompt-editor__error" role="alert">{error}</div>}
          <div class="prompt-editor__foot">
            <button type="button" class="icon-btn icon-btn--text" disabled={busy} onClick={() => setDraft(resetValue)}>{resetLabel}</button>
            <button type="button" class="icon-btn icon-btn--primary" disabled={busy} onClick={save}>{busy ? S.saving : S.save}</button>
          </div>
        </section>
      </Modal>
      {confirmClose && (
        <Modal onClose={() => setConfirmClose(false)}>
          <div class="dialog">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={() => setConfirmClose(false)}><CloseIcon /></button>
            <h2 class="dialog__title">{S.unsavedTitle}</h2>
            <div class="dialog__line">{S.unsavedLine}</div>
            <div class="dialog__actions">
              <button type="button" class="icon-btn icon-btn--text" onClick={() => setConfirmClose(false)}>{S.cancel}</button>
              <button type="button" class="icon-btn icon-btn--primary" onClick={() => { setConfirmClose(false); onClose() }}>{S.discard}</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

export function PromptSettings() {
  const [values, setValues] = useState(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(null) // 'first' | 'personal' | null

  useEffect(() => {
    let alive = true
    Promise.all([getFirstTurnPrompt(), getPersonalPrompt()])
      .then(([first, personal]) => { if (alive) setValues({ first, personal }) })
      .catch(() => { if (alive) { setFailed(true); setValues({ first: '', personal: '' }) } })
    return () => { alive = false }
  }, [])

  async function save(kind, value) {
    if (kind === 'first') {
      await setFirstTurnPrompt(value)
      setValues((v) => ({ ...v, first: value }))
    } else {
      await setPersonalPrompt(value)
      setValues((v) => ({ ...v, personal: value }))
    }
  }

  return (
    <>
      <div class="section-title">{S.sectionChat}</div>
      <div class="group group--icons">
        <button type="button" class="row row--tap" onClick={() => values && setOpen('first')}>
          <span class="row__icon" aria-hidden="true"><PromptIcon /></span>
          <span class="row__main"><span>{S.firstTurnPromptLabel}</span></span>
          <span class="row__value">{values ? firstTurnStatus(values.first) : ''}<ChevronIcon /></span>
        </button>
        <button type="button" class="row row--tap" onClick={() => values && setOpen('personal')}>
          <span class="row__icon" aria-hidden="true"><UserPromptIcon /></span>
          <span class="row__main"><span>{S.personalPromptLabel}</span></span>
          <span class="row__value">{values ? personalStatus(values.personal) : ''}<ChevronIcon /></span>
        </button>
      </div>
      {failed && <div class="settings-msg" role="alert">{S.promptLoadFailed}</div>}
      {open && values && (
        <PromptEditor
          isFirst={open === 'first'}
          initial={values[open]}
          onSave={(value) => save(open, value)}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}