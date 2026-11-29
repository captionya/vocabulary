/**
 * 输入栏：类型标识、输入框、"＋"选填项、发送。没有麦克风按钮。
 * 自动判断类型：输入时按空格分词，4 个词以内算单词（含词组），否则算句子；
 * 用户手动点过标识后，这一条不再自动改。
 */
import { useEffect, useRef, useState } from 'preact/hooks'
import { S } from './strings.js'

function guessType(text) {
  const t = text.trim()
  if (!t) return null
  return t.split(/\s+/).length <= 4 ? 'word' : 'sentence'
}

function PlusIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function SendIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  )
}

/**
 * @param {object} p
 * @param {{autoType: boolean, lastTab: 'word'|'sentence'}} p.prefs
 * @param {(input: {type: 'word'|'sentence', text: string, ctx: string, src: string, page: string}) => Promise<boolean>} p.onSubmit
 *   返回 true 表示已受理，输入栏清空
 */
export function Composer({ prefs, onSubmit }) {
  const [text, setText] = useState('')
  const [type, setType] = useState(prefs.lastTab)
  const [touched, setTouched] = useState(false)
  const [open, setOpen] = useState(false)
  const [ctx, setCtx] = useState('')
  const [src, setSrc] = useState('')
  const [page, setPage] = useState('')
  const [busy, setBusy] = useState(false)
  const area = useRef(null)

  // 偏好是异步读出来的：还没输入、没手动选时，类型跟随记录页最后所在的标签
  useEffect(() => {
    if (!touched && !text.trim()) setType(prefs.lastTab)
  }, [prefs.lastTab])

  function grow() {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }

  function onInput(e) {
    const value = e.currentTarget.value
    setText(value)
    if (prefs.autoType && !touched) {
      const guess = guessType(value)
      if (guess) setType(guess)
    }
    grow()
  }

  function toggleType() {
    setType(type === 'word' ? 'sentence' : 'word')
    setTouched(true)
  }

  async function send() {
    if (busy || !text.trim()) return
    setBusy(true)
    let ok = false
    try {
      ok = await onSubmit({ type, text, ctx, src, page })
    } finally {
      setBusy(false)
    }
    if (ok) {
      setText('')
      setCtx('')
      setSrc('')
      setPage('')
      setOpen(false)
      setTouched(false)
      grow()
    }
  }

  return (
    <div class="composer">
      {open && (
        <div>
          {type === 'word' ? (
            <input class="composer__field" value={ctx} placeholder={S.fieldContext}
              onInput={(e) => setCtx(e.currentTarget.value)} />
          ) : (
            <input class="composer__field" value={src} placeholder={S.fieldSource}
              onInput={(e) => setSrc(e.currentTarget.value)} />
          )}
          <input class="composer__field" value={page} placeholder={S.fieldPage}
            onInput={(e) => setPage(e.currentTarget.value)} />
        </div>
      )}
      <div class="composer__bar">
        <button class="type-chip" aria-label={S.typeSwitch} onClick={toggleType}>
          {type === 'word' ? S.typeWord : S.typeSentence}
        </button>
        <textarea
          ref={area}
          class="composer__input"
          rows={1}
          value={text}
          placeholder={S.inputPlaceholder}
          autocapitalize="none"
          autocorrect="off"
          spellcheck={false}
          onInput={onInput}
        />
        <button class="bar-btn" aria-label={S.morePlus} onClick={() => setOpen(!open)}>
          <PlusIcon />
        </button>
        <button class="bar-btn bar-btn--send" aria-label={S.send}
          disabled={busy || !text.trim()} onClick={send}>
          <SendIcon />
        </button>
      </div>
    </div>
  )
}
