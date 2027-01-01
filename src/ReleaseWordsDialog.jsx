import { useRef, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { releaseEntries } from './storage.js'
import { Modal } from './Modal.jsx'
import { CheckIcon, CloseIcon } from './Icons.jsx'

/** 书内词数超过这个数才显示搜索框 */
const SEARCH_MIN = 8

/**
 * 释放词条弹窗：从一本书里勾选若干词，二次确认后移回未分类，书籍保留。
 * 阶段：select（勾选）→ confirm（确认）→ saving（写入中，全部按钮禁用、不可关闭）；
 * 写入失败回到 confirm，弹窗内提示并保留选择。
 */
export function ReleaseWordsDialog({ book, entries, onClose, onDone }) {
  const [stage, setStage] = useState('select')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(() => new Set())
  const [error, setError] = useState('')
  const writingRef = useRef(false)
  const saving = stage === 'saving'

  const keyword = query.trim().toLowerCase()
  const visible = keyword
    ? entries.filter((entry) => String(entry.word || '').trim().toLowerCase().includes(keyword))
    : entries
  const allVisible = visible.length > 0 && visible.every((entry) => selected.has(entry.id))
  const selectedCount = selected.size

  function toggle(id) {
    if (saving) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAllVisible() {
    if (saving || !visible.length) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (allVisible) visible.forEach((entry) => next.delete(entry.id))
      else visible.forEach((entry) => next.add(entry.id))
      return next
    })
  }

  function close() {
    if (saving) return
    onClose()
  }

  function toConfirm() {
    if (saving || !selectedCount) return
    setError('')
    setStage('confirm')
  }

  function backToSelect() {
    if (saving) return
    setError('')
    setStage('select')
  }

  async function confirm() {
    if (writingRef.current) return
    writingRef.current = true
    setError('')
    setStage('saving')
    try {
      const count = await releaseEntries(book.id, [...selected])
      onDone(count)
    } catch (_) {
      writingRef.current = false
      setError(S.bookOperationFailed)
      setStage('confirm')
    }
  }

  return (
    <Modal onClose={close}>
      <section class="dialog release-words" role="dialog" aria-modal="true" aria-labelledby="release-words-title">
        <button type="button" class="dialog__close" aria-label={S.close} title={S.close} disabled={saving} onClick={close}><CloseIcon /></button>
        <h2 class="dialog__title" id="release-words-title">
          {stage === 'select' ? fmt(S.releaseWordsTitle, { name: book.name }) : S.releaseConfirmTitle}
        </h2>
        {stage === 'select' ? (
          <>
            {entries.length > SEARCH_MIN && (
              <input
                class="release-words__search"
                type="search"
                value={query}
                aria-label={S.releaseSearch}
                placeholder={S.releaseSearch}
                onInput={(event) => setQuery(event.currentTarget.value)} />
            )}
            <div class="release-words__bar">
              <span class="release-words__count">{fmt(S.releaseCount, { n: String(selectedCount), total: String(entries.length) })}</span>
              <button type="button" class="release-words__all" disabled={!visible.length} onClick={toggleAllVisible}>
                {allVisible ? S.releaseClearAll : S.releaseSelectAll}
              </button>
            </div>
            <div class="release-words__list">
              {visible.map((entry) => {
                const on = selected.has(entry.id)
                return (
                  <button
                    key={entry.id}
                    type="button"
                    class={on ? 'release-words__option is-on' : 'release-words__option'}
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(entry.id)}
                  >
                    <span class="release-words__word">{entry.word}</span>
                    <span class="release-words__check">{on && <CheckIcon size={16} />}</span>
                  </button>
                )
              })}
              {!visible.length && <div class="release-words__empty">{S.releaseNoMatch}</div>}
            </div>
            <div class="dialog__actions">
              <button type="button" class="icon-btn icon-btn--text" onClick={close}>{S.cancel}</button>
              <button type="button" class="icon-btn icon-btn--primary" disabled={!selectedCount} onClick={toConfirm}>
                {selectedCount ? fmt(S.releaseSubmit, { n: String(selectedCount) }) : S.releaseNone}
              </button>
            </div>
          </>
        ) : (
          <>
            <div class="dialog__line">{fmt(S.releaseConfirmLine, { name: book.name, n: String(selectedCount) })}</div>
            {error && <div class="release-words__error" role="alert">{error}</div>}
            <div class="dialog__actions">
              <button type="button" class="icon-btn icon-btn--text" disabled={saving} onClick={backToSelect}>{S.releaseBack}</button>
              <button type="button" class="icon-btn icon-btn--primary" disabled={saving} onClick={confirm}>{S.releaseConfirm}</button>
            </div>
          </>
        )}
      </section>
    </Modal>
  )
}
