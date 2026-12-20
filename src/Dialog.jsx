import { useState } from 'preact/hooks'
import { S } from './strings.js'
import { Modal } from './Modal.jsx'
import { CloseIcon } from './Icons.jsx'

/**
 * 错误统一显示：一句话点明原因，加可展开的详情（硬规则 8）。
 * @param {{error: {text: string, detail?: string}|null}} props
 */
export function ErrorLine({ error }) {
  if (!error) return null
  return (
    <div class="block">
      <div>{error.text}</div>
      {error.detail && (
        <details class="detail">
          <summary>{S.showDetail}</summary>
          <pre>{error.detail}</pre>
        </details>
      )}
    </div>
  )
}

/**
 * 多步确认框：每一步一个框，点"继续"进下一步，最后一步确认才执行 onConfirm。
 * 用来做"双重确认"（硬规则 5）。
 * @param {{
 *   steps: {title: string, lines: string[], softLines?: string[], confirmText?: string}[],
 *   onConfirm: () => void,
 *   onCancel: () => void,
 * }} props
 */
export function ConfirmDialog({ steps, onConfirm, onCancel }) {
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const step = steps[index]
  const isLast = index === steps.length - 1

  function proceed() {
    if (!isLast) {
      setIndex(index + 1)
      return
    }
    setBusy(true)
    onConfirm()
  }

  return (
    <Modal>
      <div class="dialog">
        <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={onCancel} disabled={busy}><CloseIcon /></button>
        <h2 class="dialog__title">{step.title}</h2>
        {step.lines.map((t) => (
          <div class="dialog__line" key={t}>
            {t}
          </div>
        ))}
        {(step.softLines || []).map((t) => (
          <div class="dialog__line dialog__line--soft" key={t}>
            {t}
          </div>
        ))}
        <div class="dialog__actions">
          <button class="icon-btn icon-btn--text" disabled={busy} onClick={onCancel}>
            {S.cancel}
          </button>
          <button class="icon-btn icon-btn--primary" disabled={busy} onClick={proceed}>
            {step.confirmText || S.next}
          </button>
        </div>
      </div>
    </Modal>
  )
}
