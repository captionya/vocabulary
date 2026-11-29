/**
 * 第一格：对话页。
 * 没有条目时是空白对话 + 输入栏；有条目时是"用户消息 + AI 回复"，
 * 这条首轮消息和卡片由条目现场渲染，不存进消息表。
 * M1 里卡片出来后先不做追问：录下一个词点右上角的新建。
 */
import { useEffect, useRef, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { assembleSentence, assembleWord } from './ai.js'
import { getEntry } from './storage.js'
import {
  getFailure,
  getLive,
  isRunning,
  regenerate,
  submitSentence,
  submitWord,
  subscribe,
} from './entries.js'
import { speak, speechUiError } from './speech.js'
import { toUiError } from './uiError.js'
import { ErrorLine } from './Dialog.jsx'
import { Composer } from './Composer.jsx'
import { SentenceCard, WordCard } from './Cards.jsx'
import './chat.css'

const SCROLL_SLACK = 32 // 离底部不到这么多像素，就不显示向下箭头

function ArrowDownIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 5v14M6 13l6 6 6-6" />
    </svg>
  )
}

function Notice({ notice }) {
  return (
    <div class="chat-notice">
      {notice.error ? (
        <ErrorLine error={notice.error} />
      ) : (
        (notice.lines || []).map((line) => <div key={line}>{line}</div>)
      )}
      {notice.action && <button onClick={notice.action.onClick}>{notice.action.label}</button>}
    </div>
  )
}

/** 出错但没有详情时，只显示一句话；有详情时用统一的"一句话 + 可展开详情" */
function Failure({ ui, onRegenerate }) {
  return (
    <div>
      {ui.detail ? <ErrorLine error={ui} /> : <div class="fail__text">{ui.text}</div>}
      <button class="quiet-btn" onClick={onRegenerate}>
        {S.regenerate}
      </button>
    </div>
  )
}

/**
 * @param {object} p
 * @param {string|null} p.entryId 当前打开的条目；null 是空白对话
 * @param {import('./prefs.js').Prefs} p.prefs
 * @param {(id: string|null) => void} p.onOpenEntry
 * @param {() => void} p.onOpenSettings
 */
export function Chat({ entryId, prefs, onOpenEntry, onOpenSettings }) {
  const [entry, setEntry] = useState(null)
  const [, setTick] = useState(0)
  const [notice, setNotice] = useState(null)
  const [speechErr, setSpeechErr] = useState(null)
  const [canDown, setCanDown] = useState(false)
  const [clamped, setClamped] = useState(true)
  const scrollRef = useRef(null)
  const innerRef = useRef(null)

  // 载入条目，并订阅它的变化：生成中只重绘，状态变了才重新读库
  useEffect(() => {
    setClamped(true)
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    if (!entryId) {
      setEntry(null)
      return undefined
    }
    let alive = true
    const load = async () => {
      const e = await getEntry(entryId)
      if (alive) {
        setEntry(e)
        setTick((t) => t + 1)
      }
    }
    load()
    const off = subscribe(entryId, () => {
      if (isRunning(entryId)) setTick((t) => t + 1)
      else load()
    })
    return () => {
      alive = false
      off()
    }
  }, [entryId])

  // 向下箭头：内容在屏幕下方时显示。AI 输出期间页面不自动滚动，由用户自己点
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined
    const measure = () => {
      setCanDown(el.scrollHeight - el.scrollTop - el.clientHeight > SCROLL_SLACK)
    }
    measure()
    el.addEventListener('scroll', measure, { passive: true })
    let ro = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure)
      ro.observe(el)
      if (innerRef.current) ro.observe(innerRef.current)
    }
    return () => {
      el.removeEventListener('scroll', measure)
      if (ro) ro.disconnect()
    }
  }, [entryId])

  function scrollToBottom() {
    const el = scrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }

  function onSpeak(text) {
    setSpeechErr(null)
    speak(text, { accent: prefs.accent, rate: prefs.rate }).catch((e) =>
      setSpeechErr(speechUiError(e))
    )
  }

  /** 没网、没填 key 或口令：不建条目，在原处给一句话 */
  function blockedNotice(res, forId) {
    if (res.kind === 'offline') return { entryId: forId, lines: [S.needNetwork] }
    return {
      entryId: forId,
      lines: [toUiError(res.error, '').text],
      action: { label: S.goSettings, onClick: onOpenSettings },
    }
  }

  async function handleSubmit({ type, text, ctx, src, page }) {
    setNotice(null)
    try {
      const res =
        type === 'word'
          ? await submitWord({ word: text, sentence: ctx, pageNumber: page })
          : await submitSentence({ text, sourceName: src, pageNumber: page })
      switch (res.kind) {
        case 'tooLong':
          setNotice({ entryId: null, lines: [S.tooLong] })
          return false
        case 'offline':
        case 'notReady':
          setNotice(blockedNotice(res, null))
          return false
        case 'exists': {
          const lines = [S.existsHere]
          if (res.addedDetails) lines.push(S.existsDetailsAdded)
          setNotice({ entryId: res.entry.id, lines })
          onOpenEntry(res.entry.id)
          return true
        }
        case 'created':
        case 'running':
        case 'regenerating':
          onOpenEntry(res.entry.id)
          return true
        default:
          return false
      }
    } catch (e) {
      setNotice({ entryId: null, error: toUiError(e, S.submitFailed) })
      return false
    }
  }

  async function onRegenerate() {
    setNotice(null)
    try {
      const res = await regenerate(entry.id)
      if (res.kind === 'offline' || res.kind === 'notReady') {
        setNotice(blockedNotice(res, entry.id))
      }
    } catch (e) {
      setNotice({ entryId: entry.id, error: toUiError(e, S.submitFailed) })
    }
  }

  function renderUserMessage() {
    if (entry.type === 'word') {
      return (
        <div class="bubble">
          <span>{entry.word}</span>
        </div>
      )
    }
    const meta = [
      entry.sourceName ? fmt(S.sourcePrefix, { name: entry.sourceName }) : '',
      entry.pageNumber ? fmt(S.pageLabel, { n: entry.pageNumber }) : '',
    ].filter(Boolean)
    const long = entry.original.length > 160 || entry.original.includes('\n')
    return (
      <div>
        <div class={long && clamped ? 'bubble bubble--clamp' : 'bubble'}>{entry.original}</div>
        {long && (
          <button class="bubble-toggle" onClick={() => setClamped(!clamped)}>
            {clamped ? S.expand : S.collapse}
          </button>
        )}
        {meta.length > 0 && <span class="bubble__meta">{meta.join(' · ')}</span>}
      </div>
    )
  }

  function renderReply() {
    const running = isRunning(entry.id)
    const live = running ? getLive(entry.id) : null
    const explained = entry.status === 'explained' && !running

    if (!running && !explained) {
      const failure = getFailure(entry.id)
      const ui = failure
        ? toUiError(failure, S.generateFailed)
        : { text: entry.status === 'pending' ? S.errInterrupted : S.generateFailed, detail: '' }
      return <Failure ui={ui} onRegenerate={onRegenerate} />
    }

    if (entry.type === 'word') {
      const w = running ? assembleWord(live ? live.blocks : []) : null
      return (
        <WordCard
          title={entry.word}
          senses={running ? w.senses : entry.senses || []}
          occurrences={entry.occurrences || []}
          running={running}
          ended={running ? w.ended : true}
          hasContext={(entry.occurrences || []).some((o) => o.sentence)}
          always={prefs.alwaysZh}
          onSpeak={onSpeak}
        />
      )
    }
    const s = running ? assembleSentence(live ? live.blocks : []) : null
    return (
      <SentenceCard
        segments={running ? s.segments : entry.segments || []}
        running={running}
        ended={running ? s.ended : true}
      />
    )
  }

  const shownNotice = notice && notice.entryId === (entryId || null) ? notice : null
  const running = entry ? isRunning(entry.id) : false

  return (
    <div class="chat">
      <div class="chat__body">
        <div class="chat__scroll" ref={scrollRef}>
          <div
            class={entryId ? 'chat__inner' : 'chat__inner chat__inner--empty'}
            ref={innerRef}
          >
            {!entryId && <div class="empty">{S.chatEmpty}</div>}
            {shownNotice && <Notice notice={shownNotice} />}
            {entry && (
              <div>
                {renderUserMessage()}
                <div class="reply">{renderReply()}</div>
              </div>
            )}
          </div>
        </div>
        {canDown && (
          <button class="down-btn" aria-label={S.scrollDown} onClick={scrollToBottom}>
            {running ? S.replying : <ArrowDownIcon />}
          </button>
        )}
      </div>
      {speechErr && (
        <div class="chat-notice chat-notice--bar">
          <ErrorLine error={speechErr} />
        </div>
      )}
      {entryId ? (
        <div class="composer-later">{S.composerLater}</div>
      ) : (
        <Composer prefs={prefs} onSubmit={handleSubmit} />
      )}
    </div>
  )
}
