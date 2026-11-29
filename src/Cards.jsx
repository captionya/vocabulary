/**
 * 对话页里的两种回复：单词卡片、句子卡片。
 * 只负责显示；内容由 Chat.jsx 传进来。展开状态不记忆（组件重新挂载就收起）。
 */
import { useState } from 'preact/hooks'
import { S, fmt } from './strings.js'

export function SpeakerIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  )
}

/** 中文：默认收起，点开才显示；"始终显示中文"开着时直接显示 */
function ZhBlock({ zh, always }) {
  const [open, setOpen] = useState(false)
  if (always) return <div class="zh">{zh}</div>
  if (open) {
    return (
      <div class="zh" onClick={() => setOpen(false)}>
        {zh}
      </div>
    )
  }
  return (
    <button class="zh-toggle" onClick={() => setOpen(true)}>
      {S.showZh}
    </button>
  )
}

function Skeleton() {
  return (
    <div class="skeleton" aria-hidden="true">
      <div class="skeleton__line" />
      <div class="skeleton__line" />
      <div class="skeleton__line" />
    </div>
  )
}

/**
 * @param {object} p
 * @param {string} p.title 单词（用户输入的写法）
 * @param {{definition: {en: string, zh: string}, examples: {en: string, zh: string}[]}[]} p.senses
 * @param {{sentence?: string, pageNumber?: string}[]} p.occurrences
 * @param {boolean} p.running 还在生成
 * @param {boolean} p.ended 已收到结束标记
 * @param {boolean} p.hasContext 这张卡有原句：第一个义项标出
 * @param {boolean} p.always 始终显示中文
 * @param {(text: string) => void} p.onSpeak
 */
export function WordCard({ title, senses, occurrences, running, ended, hasContext, always, onSpeak }) {
  const occ = occurrences.filter((o) => o.sentence || o.pageNumber)
  return (
    <div>
      <div class="word-head">
        <h2 class="word-title" onClick={() => onSpeak(title)}>
          {title}
        </h2>
        <button class="speaker" aria-label={S.speak} onClick={() => onSpeak(title)}>
          <SpeakerIcon />
        </button>
      </div>

      {senses.map((s, i) => (
        <div class="sense fade-in" key={i}>
          {i === 0 && hasContext && <div class="tag">{S.senseInContext}</div>}
          <div class="sense__en">{s.definition.en}</div>
          <ZhBlock zh={s.definition.zh} always={always} />
          {s.examples.map((ex, j) => (
            <div class="example fade-in" key={j}>
              <div class="example__row">
                <div class="example__en">{ex.en}</div>
                <button class="speaker" aria-label={S.speak} onClick={() => onSpeak(ex.en)}>
                  <SpeakerIcon />
                </button>
              </div>
              <ZhBlock zh={ex.zh} always={always} />
            </div>
          ))}
        </div>
      ))}

      {running && !ended && <Skeleton />}

      {!running && occ.length > 0 && (
        <div class="occ">
          <div class="occ__title">{S.occurrences}</div>
          {occ.map((o, i) => (
            <div class="occ__item" key={i}>
              {o.sentence}
              {o.sentence && o.pageNumber ? ' · ' : ''}
              {o.pageNumber ? fmt(S.pageLabel, { n: o.pageNumber }) : ''}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * @param {object} p
 * @param {{original: string, simplified: string}[]} p.segments
 * @param {boolean} p.running
 * @param {boolean} p.ended
 */
export function SentenceCard({ segments, running, ended }) {
  return (
    <div>
      {segments.map((seg, i) => (
        <div class="seg fade-in" key={i}>
          <div class="seg__orig">{seg.original}</div>
          <div class="seg__simple">{seg.simplified}</div>
        </div>
      ))}
      {running && !ended && <Skeleton />}
    </div>
  )
}
