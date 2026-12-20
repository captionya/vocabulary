/**
 * 当前调度下某词条的有效到期日（YYYY-MM-DD）；不到期/已毕业/非已解释返回 null。
 * FSRS：优先 entry.fsrs.due；旧词没有 fsrs 时回退到 classic 的 review.nextDue（仅未毕业）。
 * 经典：review.nextDue（仅未毕业）。
 */
export function effectiveDueOf(entry, scheduler) {
  if (!entry || entry.status !== 'explained') return null
  if (scheduler === 'fsrs') {
    if (entry.fsrs && typeof entry.fsrs.due === 'string') return entry.fsrs.due
    if (entry.review && !entry.review.graduated && entry.review.nextDue) return entry.review.nextDue
    return null
  }
  if (entry.review && !entry.review.graduated && entry.review.nextDue) return entry.review.nextDue
  return null
}